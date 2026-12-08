<?php

namespace Tests\Feature;

use App\Services\AppRecords;
use App\Services\InstantMessageAccess;
use App\Services\InstantMessageDelivery;
use App\Services\PushDelivery;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Laravel\Passport\Passport;
use Tests\CreatesBrain;
use Tests\TestCase;

class InstantMessageApiTest extends TestCase
{
    use CreatesBrain, LazilyRefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.instant_messages' => ['enabled' => true, 'endpoint' => 'https://vault.example', 'mount' => 'transit', 'key' => 'messages', 'token' => 'fixture']]);
        $keys = [];
        Http::fake(function ($request) use (&$keys) {
            if (str_ends_with($request->url(), '/im/publish') || str_contains($request->url(), 'api.sandbox.push.apple.com')) {
                return Http::response([], 204);
            }
            if (str_contains($request->url(), '/encrypt/')) {
                $wrapped = 'vault:v1:'.base64_encode(random_bytes(32));
                $keys[$wrapped] = $request['plaintext'];

                return Http::response(['data' => ['ciphertext' => $wrapped]]);
            }

            return Http::response(['data' => ['plaintext' => $keys[$request['ciphertext']]]]);
        });
    }

    public function test_self_message_retry_threads_and_account_isolation(): void
    {
        $alice = $this->owner();
        $bob = $this->owner();
        Passport::actingAs($alice, ['app:read', 'app:write']);
        $this->putJson('/api/v1/app/im/settings', ['enabled' => true])->assertOk();
        $conversation = $this->postJson('/api/v1/app/im/conversations', ['type' => 'self'])->assertCreated()->json('id');
        $this->postJson('/api/v1/app/im/conversations', ['type' => 'self'])->assertJsonPath('id', $conversation);
        $id = (string) Str::uuid();
        $input = ['id' => $id, 'body' => 'Private message'];
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", $input)->assertCreated()->assertJsonPath('body', 'Private message');
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", $input)->assertCreated()->assertJsonPath('id', $id);
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", ['id' => $id, 'body' => 'changed'])->assertConflict();
        $this->assertDatabaseCount('im_messages', 1);
        $this->assertDatabaseCount('im_events', 1);
        $this->getJson('/api/v1/app/im/events')->assertJsonCount(1, 'items')->assertJsonPath('items.0.messageId', $id)->assertJsonMissingPath('items.0.body');
        $this->assertStringNotContainsString('Private message', DB::table('im_messages')->first()->body);
        $reply = (string) Str::uuid();
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", ['id' => $reply, 'body' => 'Reply', 'parentId' => $id])->assertCreated();
        $this->getJson("/api/v1/app/im/conversations/$conversation/messages?parentId=$id")->assertJsonCount(1, 'items')->assertJsonPath('items.0.id', $reply);
        $read = $this->postJson("/api/v1/app/im/conversations/$conversation/read", ['messageId' => $reply])->assertOk()->json('cursor');
        $this->postJson("/api/v1/app/im/conversations/$conversation/read", ['messageId' => $id])->assertJsonPath('cursor', $read);
        $this->getJson('/api/v1/app/im/conversations')->assertJsonPath('items.0.readCursor', $read);
        $this->getJson('/api/v1/app/im/events')->assertJsonCount(3, 'items')->assertJsonPath('items.2.type', 'im.read')->assertJsonPath('items.2.messageId', $reply);
        Passport::actingAs($bob, ['app:read', 'app:write']);
        $this->putJson('/api/v1/app/im/settings', ['enabled' => true])->assertOk();
        $this->getJson("/api/v1/app/im/conversations/$conversation/messages")->assertNotFound();
        $this->postJson("/api/v1/app/im/conversations/$conversation/read", ['messageId' => $reply])->assertNotFound();
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", ['id' => (string) Str::uuid(), 'body' => 'Intrusion'])->assertNotFound();
    }

    public function test_group_membership_hides_history_before_acceptance_and_after_leave(): void
    {
        $alice = $this->owner();
        $bob = $this->owner();
        $charlie = $this->owner();
        foreach ([$alice, $bob, $charlie] as $user) {
            Passport::actingAs($user, ['app:read', 'app:write']);
            $this->putJson('/api/v1/app/im/settings', ['enabled' => true])->assertOk();
        }
        Passport::actingAs($alice, ['app:read', 'app:write']);
        foreach ([$bob, $charlie] as $friend) {
            $this->postJson('/api/v1/app/im/friends', ['email' => $friend->email])->assertOk();
        }
        foreach ([$bob, $charlie] as $friend) {
            Passport::actingAs($friend, ['app:read', 'app:write']);
            $friendship = $this->getJson('/api/v1/app/im/friends')->assertJsonCount(1, 'items')->json('items.0.id');
            $this->postJson("/api/v1/app/im/friends/$friendship/accept")->assertOk();
        }
        Passport::actingAs($alice, ['app:read', 'app:write']);
        $members = array_column($this->getJson('/api/v1/app/im/friends')->json('items'), 'accountId');
        $direct = $this->postJson('/api/v1/app/im/conversations', ['type' => 'direct', 'memberIds' => [$members[0]]])->assertCreated()->json('id');
        $this->postJson('/api/v1/app/im/conversations', ['type' => 'direct', 'memberIds' => [$members[0]]])->assertJsonPath('id', $direct);
        $this->postJson('/api/v1/app/im/conversations', ['type' => 'direct', 'memberIds' => [str_repeat('a', 64)]])->assertUnprocessable();
        $groupInput = ['type' => 'group', 'operationId' => (string) Str::uuid(), 'memberIds' => $members, 'title' => 'Private group'];
        $conversation = $this->postJson('/api/v1/app/im/conversations', $groupInput)->assertCreated()->assertJsonCount(3, 'members')->json('id');
        $this->postJson('/api/v1/app/im/conversations', $groupInput)->assertCreated()->assertJsonPath('id', $conversation);
        $this->postJson('/api/v1/app/im/conversations', array_replace($groupInput, ['title' => 'Changed']))->assertConflict();
        $this->assertDatabaseCount('im_conversations', 2);
        $old = (string) Str::uuid();
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", ['id' => $old, 'body' => 'Before joining'])->assertCreated();
        Passport::actingAs($bob, ['app:read', 'app:write']);
        $this->putJson('/api/v1/app/im/settings', ['enabled' => false])->assertOk();
        $this->getJson("/api/v1/app/im/conversations/$conversation/messages")->assertForbidden();
        $inviteId = $this->getJson('/api/v1/app/im/invitations')->assertJsonPath('groups.0.title', 'Private group')->json('groups.0.inviteId');
        $acceptOperation = (string) Str::uuid();
        $this->postJson("/api/v1/app/im/conversations/$conversation/accept", ['operationId' => $acceptOperation, 'inviteId' => $inviteId, 'enable' => true])->assertOk();
        $this->postJson("/api/v1/app/im/conversations/$conversation/accept", ['operationId' => $acceptOperation, 'inviteId' => $inviteId])->assertOk();
        $this->getJson("/api/v1/app/im/conversations/$conversation/messages")->assertJsonCount(0, 'items');
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", ['id' => (string) Str::uuid(), 'body' => 'No old parent', 'parentId' => $old])->assertNotFound();
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", ['id' => (string) Str::uuid(), 'body' => 'After joining'])->assertCreated();
        $this->getJson('/api/v1/app/im/events')->assertJsonCount(1, 'items');
        $leaveOperation = (string) Str::uuid();
        $this->postJson("/api/v1/app/im/conversations/$conversation/leave", ['operationId' => $leaveOperation])->assertOk();
        $this->getJson("/api/v1/app/im/conversations/$conversation/messages")->assertNotFound();
        $this->getJson('/api/v1/app/im/events')->assertJsonCount(0, 'items');
        Passport::actingAs($alice, ['app:read', 'app:write']);
        $bobAccount = hash_hmac('sha256', 'proteus-life:'.$bob->id, config('app.key'));
        $this->postJson("/api/v1/app/im/conversations/$conversation/invite", ['accountId' => $bobAccount, 'operationId' => (string) Str::uuid()])->assertOk();
        Passport::actingAs($bob, ['app:read', 'app:write']);
        $nextInvite = $this->getJson('/api/v1/app/im/invitations')->json('groups.0.inviteId');
        $this->assertNotSame($inviteId, $nextInvite);
        $this->postJson("/api/v1/app/im/conversations/$conversation/accept", ['operationId' => (string) Str::uuid(), 'inviteId' => $inviteId])->assertNotFound();
        $this->postJson("/api/v1/app/im/conversations/$conversation/accept", ['operationId' => (string) Str::uuid(), 'inviteId' => $nextInvite])->assertOk();
        $this->postJson("/api/v1/app/im/conversations/$conversation/leave", ['operationId' => $leaveOperation])->assertOk();
        $this->postJson("/api/v1/app/im/conversations/$conversation/leave", ['operationId' => $acceptOperation])->assertConflict();
        $this->getJson("/api/v1/app/im/operations/$leaveOperation")->assertOk()->assertJsonPath('action', 'leave')->assertJsonPath('applied', true);
        $this->getJson("/api/v1/app/im/conversations/$conversation/messages")->assertJsonCount(0, 'items');
        Passport::actingAs($alice, ['app:read', 'app:write']);
        $removeOperation = (string) Str::uuid();
        $this->postJson("/api/v1/app/im/conversations/$conversation/members/$bobAccount/remove", ['operationId' => $removeOperation])->assertOk();
        $this->postJson("/api/v1/app/im/conversations/$conversation/members/$bobAccount/remove", ['operationId' => $removeOperation])->assertOk();
        Passport::actingAs($bob, ['app:read', 'app:write']);
        $this->getJson("/api/v1/app/im/conversations/$conversation/messages")->assertNotFound();
    }

    public function test_unconfigured_service_cannot_be_enabled(): void
    {
        config(['services.instant_messages.token' => null]);
        Passport::actingAs($this->owner(), ['app:read', 'app:write']);
        $this->getJson('/api/v1/app/im/settings')->assertJsonPath('available', false);
        $this->putJson('/api/v1/app/im/settings', ['enabled' => true])->assertStatus(503);
    }

    public function test_invitation_acknowledgement_and_outbox_do_not_disclose_account_existence(): void
    {
        $sender = $this->owner();
        $recipient = $this->owner();
        Passport::actingAs($sender, ['app:read', 'app:write']);
        $this->putJson('/api/v1/app/im/settings', ['enabled' => true])->assertOk();
        $this->postJson('/api/v1/app/im/friends', ['email' => $recipient->email])->assertExactJson(['acknowledged' => true]);
        $this->postJson('/api/v1/app/im/friends', ['email' => 'nobody@example.test'])->assertExactJson(['acknowledged' => true]);
        $this->getJson('/api/v1/app/im/friends')->assertExactJson(['items' => []]);
        Passport::actingAs($recipient, ['app:read', 'app:write']);
        $this->putJson('/api/v1/app/im/settings', ['enabled' => true])->assertOk();
        $invite = $this->getJson('/api/v1/app/im/friends')->json('items.0.id');
        $this->postJson("/api/v1/app/im/friends/$invite/decline")->assertJsonPath('declined', true);
        Passport::actingAs($sender, ['app:read', 'app:write']);
        $this->postJson('/api/v1/app/im/friends', ['email' => $recipient->email])->assertOk();
        $this->postJson('/api/v1/app/im/friends/withdraw', ['email' => $recipient->email])->assertExactJson(['acknowledged' => true]);
        $this->postJson('/api/v1/app/im/friends/withdraw', ['email' => 'nobody@example.test'])->assertExactJson(['acknowledged' => true]);
        Passport::actingAs($recipient, ['app:read', 'app:write']);
        $this->getJson('/api/v1/app/im/friends')->assertExactJson(['items' => []]);
    }

    public function test_runtime_keyring_can_restore_history_and_missing_key_fails_closed(): void
    {
        $path = tempnam(dirname(base_path()), 'im-test-');
        chmod($path, 0600);
        file_put_contents($path, json_encode(['active' => 'v1', 'keys' => ['v1' => base64_encode(random_bytes(32))]]));
        try {
            config(['services.instant_messages.provider' => 'keyring', 'services.instant_messages.keyring_path' => $path]);
            Passport::actingAs($this->owner(), ['app:read', 'app:write']);
            $this->putJson('/api/v1/app/im/settings', ['enabled' => true])->assertOk();
            $conversation = $this->postJson('/api/v1/app/im/conversations', ['type' => 'self'])->json('id');
            $this->postJson("/api/v1/app/im/conversations/$conversation/messages", ['id' => (string) Str::uuid(), 'body' => 'Volatile key'])->assertCreated();
            $this->getJson("/api/v1/app/im/conversations/$conversation/messages")->assertJsonPath('items.0.body', 'Volatile key');
            unlink($path);
            $this->getJson("/api/v1/app/im/conversations/$conversation/messages")->assertStatus(503);
        } finally {
            if (file_exists($path)) {
                unlink($path);
            }
        }
    }

    public function test_block_hides_direct_history_and_events_and_prevents_sends(): void
    {
        $alice = $this->owner();
        $bob = $this->owner();
        foreach ([$alice, $bob] as $person) {
            Passport::actingAs($person, ['app:read', 'app:write']);
            $this->putJson('/api/v1/app/im/settings', ['enabled' => true])->assertOk();
        }
        Passport::actingAs($alice, ['app:read', 'app:write']);
        $this->postJson('/api/v1/app/im/friends', ['email' => $bob->email])->assertOk();
        Passport::actingAs($bob, ['app:read', 'app:write']);
        $id = $this->getJson('/api/v1/app/im/friends')->json('items.0.id');
        $this->postJson("/api/v1/app/im/friends/$id/accept")->assertOk();
        $aliceId = hash_hmac('sha256', 'proteus-life:'.$alice->id, config('app.key'));
        app(AppRecords::class)->save($alice, 'push-subscriptions', ['deviceId' => (string) Str::uuid(), 'platform' => 'apns', 'token' => str_repeat('a', 64), 'environment' => 'sandbox']);
        $conversation = $this->postJson('/api/v1/app/im/conversations', ['type' => 'direct', 'memberIds' => [$aliceId]])->assertCreated()->json('id');
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", ['id' => (string) Str::uuid(), 'body' => 'Before block'])->assertCreated();
        $notices = array_values(array_filter(app(AppRecords::class)->all($alice, 'notifications'), fn ($notice) => $notice['type'] === 'im.message'));
        $this->assertSame('New instant message', $notices[0]['body']);
        $this->assertStringNotContainsString('Before block', json_encode($notices[0]));
        $this->assertTrue(app(InstantMessageAccess::class)->canNotify($alice->id, $notices[0]));
        $this->assertDatabaseHas('app_records', ['user_id' => $alice->id, 'kind' => 'push-outbox']);
        $this->postJson("/api/v1/app/im/friends/$id/block")->assertOk();
        $this->assertFalse(app(InstantMessageAccess::class)->canNotify($alice->id, $notices[0]));
        app(PushDelivery::class)->deliverPending($alice);
        $this->assertDatabaseMissing('app_records', ['user_id' => $alice->id, 'kind' => 'push-outbox']);
        Passport::actingAs($alice, ['app:read', 'app:write']);
        $this->getJson("/api/v1/app/im/conversations/$conversation/messages")->assertNotFound();
        $this->getJson('/api/v1/app/im/events')->assertJsonCount(0, 'items');
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", ['id' => (string) Str::uuid(), 'body' => 'Blocked'])->assertNotFound();
        $this->postJson("/api/v1/app/im/friends/$id/unblock")->assertNotFound();
        Passport::actingAs($bob, ['app:read', 'app:write']);
        $this->postJson("/api/v1/app/im/friends/$id/unblock")->assertOk();
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", ['id' => (string) Str::uuid(), 'body' => 'No friendship'])->assertForbidden();
    }

    public function test_relay_ticket_is_account_bound_and_publish_contains_only_identifiers(): void
    {
        $secret = str_repeat('a', 64);
        config(['services.instant_messages.relay_url' => 'wss://relay.example', 'services.instant_messages.relay_secret' => $secret]);
        $user = $this->owner();
        Passport::actingAs($user, ['app:read', 'app:write']);
        $this->putJson('/api/v1/app/im/settings', ['enabled' => true])->assertOk();
        $ticket = $this->getJson('/api/v1/app/im/relay-ticket')->assertOk()->assertJsonPath('url', 'wss://relay.example/im/socket')->json('ticket');
        [$payload, $signature] = explode('.', $ticket);
        $this->assertSame(rtrim(strtr(base64_encode(hash_hmac('sha256', $payload, hex2bin($secret), true)), '+/', '-_'), '='), $signature);
        $data = json_decode(base64_decode(strtr($payload, '-_', '+/')), true);
        $this->assertSame(hash_hmac('sha256', 'proteus-life:'.$user->id, config('app.key')), $data['sub']);
        $conversation = $this->postJson('/api/v1/app/im/conversations', ['type' => 'self'])->json('id');
        $id = (string) Str::uuid();
        $device = (string) Str::uuid();
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", ['id' => $id, 'body' => 'Never send this to relay', 'sourceDeviceId' => $device])->assertCreated();
        Http::assertSent(fn ($request) => $request->url() === 'https://relay.example/im/publish' && $request['messageId'] === $id && $request['sourceDeviceId'] === $device && ! isset($request['body']));
    }

    public function test_message_update_emits_a_distinct_silent_cursor_and_rolls_back_with_the_edit(): void
    {
        $user = $this->owner();
        Passport::actingAs($user, ['app:read', 'app:write']);
        $this->putJson('/api/v1/app/im/settings', ['enabled' => true])->assertOk();
        $conversation = $this->postJson('/api/v1/app/im/conversations', ['type' => 'self'])->json('id');
        $message = (string) Str::uuid();
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", ['id' => $message, 'body' => 'Scratch'])->assertCreated();
        DB::transaction(fn () => InstantMessageDelivery::updated($conversation, $message, $user->id));
        $this->getJson('/api/v1/app/im/events')->assertJsonCount(2, 'items')->assertJsonPath('items.1.type', 'im.updated')->assertJsonPath('items.1.messageId', $message);
        try {
            DB::transaction(function () use ($conversation, $message, $user) {
                InstantMessageDelivery::updated($conversation, $message, $user->id);
                throw new \RuntimeException('rollback');
            });
        } catch (\RuntimeException) {
        }
        $this->assertDatabaseCount('im_events', 2);
    }

    public function test_presence_is_private_to_friends_and_expires_across_devices(): void
    {
        $alice = $this->owner();
        $bob = $this->owner();
        foreach ([$alice, $bob] as $user) {
            Passport::actingAs($user, ['app:read', 'app:write']);
            $this->putJson('/api/v1/app/im/settings', ['enabled' => true])->assertOk();
        }
        Passport::actingAs($alice, ['app:read', 'app:write']);
        $this->postJson('/api/v1/app/im/friends', ['email' => $bob->email])->assertOk();
        Passport::actingAs($bob, ['app:read', 'app:write']);
        $this->getJson('/api/v1/app/im/friends')->assertJsonMissingPath('items.0.presence');
        $id = $this->getJson('/api/v1/app/im/friends')->json('items.0.id');
        $this->postJson("/api/v1/app/im/friends/$id/accept")->assertOk();
        $this->putJson('/api/v1/app/im/presence', ['deviceId' => (string) Str::uuid(), 'active' => true])->assertOk();
        Passport::actingAs($alice, ['app:read', 'app:write']);
        $this->getJson('/api/v1/app/im/friends')->assertJsonPath('items.0.presence', 'available');
        Passport::actingAs($bob, ['app:read', 'app:write']);
        $this->putJson('/api/v1/app/im/settings', ['availability' => 'offline'])->assertOk();
        Passport::actingAs($alice, ['app:read', 'app:write']);
        $this->getJson('/api/v1/app/im/friends')->assertJsonPath('items.0.presence', 'offline');
        Passport::actingAs($bob, ['app:read', 'app:write']);
        $this->putJson('/api/v1/app/im/settings', ['availability' => 'automatic'])->assertOk();
        $this->travel(91)->seconds();
        Passport::actingAs($alice, ['app:read', 'app:write']);
        $this->getJson('/api/v1/app/im/friends')->assertJsonPath('items.0.presence', 'offline');
        $this->travelBack();
    }

    public function test_giphy_identifier_is_encrypted_and_retries_are_bound_to_it(): void
    {
        config(['services.instant_messages.giphy_public_key' => 'public-fixture']);
        Passport::actingAs($this->owner(), ['app:read', 'app:write']);
        $this->putJson('/api/v1/app/im/settings', ['enabled' => true])->assertJsonPath('giphyKey', 'public-fixture');
        $conversation = $this->postJson('/api/v1/app/im/conversations', ['type' => 'self'])->json('id');
        $id = (string) Str::uuid();
        $message = ['id' => $id, 'gifId' => 'GifExample123'];
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", $message)->assertCreated()->assertJsonPath('gifId', 'GifExample123');
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", $message)->assertCreated()->assertJsonPath('id', $id);
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", ['id' => $id, 'gifId' => 'Other123'])->assertConflict();
        $this->postJson("/api/v1/app/im/conversations/$conversation/messages", ['id' => (string) Str::uuid(), 'gifId' => 'bad/id'])->assertUnprocessable();
        $this->assertStringNotContainsString('GifExample123', DB::table('im_messages')->where('id', $id)->value('gif_id'));
        $this->getJson("/api/v1/app/im/conversations/$conversation/messages")->assertJsonPath('items.0.gifId', 'GifExample123');
    }

    public function test_disabled_recipient_can_review_and_enable_accept_from_invitation(): void
    {
        $sender = $this->owner();
        $recipient = $this->owner();
        Passport::actingAs($sender, ['app:read', 'app:write']);
        $this->putJson('/api/v1/app/im/settings', ['enabled' => true])->assertOk();
        $this->postJson('/api/v1/app/im/friends', ['email' => $recipient->email])->assertOk();
        $notice = app(AppRecords::class)->all($recipient, 'notifications')[0];
        $this->assertSame('im.invitation', $notice['type']);
        $this->assertTrue(app(InstantMessageAccess::class)->canNotify($recipient->id, $notice));
        Passport::actingAs($recipient, ['app:read', 'app:write']);
        $id = $this->getJson('/api/v1/app/im/invitations')->assertOk()->assertJsonPath('items.0.displayName', $sender->name)->json('items.0.id');
        $this->postJson("/api/v1/app/im/friends/$id/accept", ['enable' => true])->assertOk();
        $this->getJson('/api/v1/app/im/settings')->assertJsonPath('enabled', true);
        $this->getJson('/api/v1/app/im/invitations')->assertJsonCount(0, 'items');
        $this->assertFalse(app(InstantMessageAccess::class)->canNotify($recipient->id, $notice));
    }

    public function test_disabled_recipient_can_decline_own_invitation(): void
    {
        $sender = $this->owner();
        $recipient = $this->owner();
        $unrelated = $this->owner();
        Passport::actingAs($sender, ['app:read', 'app:write']);
        $this->putJson('/api/v1/app/im/settings', ['enabled' => true])->assertOk();
        $this->postJson('/api/v1/app/im/friends', ['email' => $recipient->email])->assertOk();
        Passport::actingAs($recipient, ['app:read', 'app:write']);
        $id = $this->getJson('/api/v1/app/im/invitations')->json('items.0.id');
        Passport::actingAs($unrelated, ['app:read', 'app:write']);
        $this->postJson("/api/v1/app/im/friends/$id/decline")->assertNotFound();
        Passport::actingAs($recipient, ['app:read', 'app:write']);
        $this->postJson("/api/v1/app/im/friends/$id/decline")->assertOk();
        $this->getJson('/api/v1/app/im/settings')->assertJsonPath('enabled', false);
    }

    public function test_apns_uses_the_instant_message_chime_and_respects_mute(): void
    {
        $path = tempnam(dirname(base_path()), 'im-push-key-');
        $key = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
        openssl_pkey_export($key, $pem);
        file_put_contents($path, $pem);
        try {
            config(['push.apns_key_path' => $path, 'push.apns_key_id' => 'TEST', 'push.apns_team_id' => 'TEST', 'push.apns_topic' => 'test.proteus']);
            Http::fake(['api.sandbox.push.apple.com/*' => Http::response([], 200)]);
            $target = ['platform' => 'apns', 'environment' => 'sandbox', 'token' => str_repeat('a', 64)];
            $notice = ['type' => 'im.message', 'eventId' => (string) Str::uuid(), 'occurredAt' => now()->toISOString()];
            $this->assertSame('accepted', app(PushDelivery::class)->deliver($target, $notice));
            $this->assertSame('accepted', app(PushDelivery::class)->deliver($target, $notice + ['sound' => false]));
            Http::assertSent(fn ($request) => ($request['aps']['sound'] ?? null) === 'instant-message.wav');
            Http::assertSent(fn ($request) => ! isset($request['aps']['sound']));
        } finally {
            unlink($path);
        }
    }
}

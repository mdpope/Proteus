<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\AppRecords;
use App\Services\PushDelivery;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Laravel\Passport\Passport;
use Tests\CreatesBrain;
use Tests\TestCase;

class AppApiTest extends TestCase
{
    use CreatesBrain, LazilyRefreshDatabase;

    public function test_explicit_scopes_and_account_binding_are_required(): void
    {
        $this->getJson('/api/v1/app')->assertUnauthorized();
        $user = $this->owner();
        Passport::actingAs($user, ['brain:read', 'brain:write']);
        $this->getJson('/api/v1/app')->assertForbidden();
        $this->postJson('/api/v1/app/links', [])->assertForbidden();
        Passport::actingAs($user, ['app:read']);
        $this->getJson('/api/v1/app')->assertOk()->assertJsonPath('preferences.defaultMacId', null)->assertJsonPath('preferences.allowanceDisplay', 'compact');
        $this->putJson('/api/v1/app/preferences', ['timezone' => 'America/Denver'])->assertForbidden();
        Passport::actingAs($user, ['app:read', 'app:write']);
        $this->putJson('/api/v1/app/preferences', ['expectedAccountId' => str_repeat('f', 64), 'timezone' => 'America/Denver'])->assertConflict();
        $nativeHost = (string) Str::uuid();
        $this->putJson('/api/v1/app/preferences', ['defaultMacId' => $nativeHost])->assertOk()->assertJsonPath('defaultMacId', $nativeHost);
        $this->assertDatabaseCount('remote_destinations', 0);
        $this->putJson('/api/v1/app/preferences', ['timezone' => 'America/Denver', 'allowanceDisplay' => 'collapsed'])->assertOk();
        $this->getJson('/api/v1/app')->assertJsonPath('preferences.timezone', 'America/Denver')->assertJsonPath('preferences.allowanceDisplay', 'collapsed');
    }

    public function test_shared_lists_enforce_revisions_and_account_isolation(): void
    {
        $user = $this->owner();
        Passport::actingAs($user, ['app:read', 'app:write']);
        $input = ['name' => 'Synthetic team', 'instructions' => 'Share one update', 'timezone' => 'America/Denver', 'members' => [['id' => 'alex', 'name' => 'Alex', 'mode' => 'fixed'], ['id' => 'sam', 'name' => 'Sam', 'mode' => 'random']], 'links' => [['id' => 'tool', 'title' => 'Tool', 'url' => 'https://example.test/board?view=team']]];
        $created = $this->postJson('/api/v1/app/team-lists', $input)->assertCreated()->assertJsonPath('revision', 1)->assertJsonPath('links.0.url', 'https://example.test/board?view=team')->json();
        $this->putJson('/api/v1/app/team-lists/'.$created['id'], $input + ['expectedRevision' => 1])->assertOk()->assertJsonPath('revision', 2);
        $this->putJson('/api/v1/app/team-lists/'.$created['id'], $input + ['expectedRevision' => 1])->assertConflict();
        $this->deleteJson('/api/v1/app/team-lists/'.$created['id'])->assertUnprocessable();
        $this->deleteJson('/api/v1/app/team-lists/'.$created['id'], ['expectedRevision' => 1])->assertConflict();
        Passport::actingAs($this->owner(), ['app:read', 'app:write']);
        $this->getJson('/api/v1/app/team-lists')->assertExactJson(['items' => []]);
        $this->deleteJson('/api/v1/app/team-lists/'.$created['id'])->assertNotFound();
        $this->putJson('/api/v1/app/team-lists/'.$created['id'], $input + ['expectedRevision' => 2])->assertNotFound();
        $this->assertDatabaseCount('app_records', 1);
        $this->assertStringNotContainsString('Synthetic team', DB::table('app_records')->value('payload'));
        Passport::actingAs($user, ['app:read', 'app:write']);
        $this->deleteJson('/api/v1/app/team-lists/'.$created['id'], ['expectedRevision' => 2])->assertOk();
        $this->assertDatabaseCount('app_records', 0);
    }

    public function test_camera_catalog_and_grid_layouts_are_account_scoped_and_revision_checked(): void
    {
        $url = '/api/v1/app/security-cameras';
        $this->getJson($url)->assertUnauthorized();
        $owner = $this->owner();
        Passport::actingAs($owner, ['app:read']);
        $this->getJson($url)->assertOk()->assertJsonPath('revision', 0)->assertJsonPath('enabled', false);
        $this->putJson($url, [])->assertForbidden();
        Passport::actingAs($owner, ['app:read', 'app:write']);
        $camera = [
            'id' => (string) Str::uuid(), 'name' => 'Synthetic driveway', 'address' => 'nvr.example.test', 'port' => 554,
            'channel' => 1, 'sd' => ['codec' => 'h264', 'width' => 360, 'height' => 640],
            'hd' => ['codec' => 'h265', 'width' => 1080, 'height' => 1920], 'vaultItemId' => (string) Str::uuid(),
        ];
        $tile = ['cameraId' => $camera['id'], 'quality' => 'hd', 'x' => 0.25, 'y' => 0, 'width' => 0.75, 'height' => 1];
        $grid = ['id' => (string) Str::uuid(), 'name' => 'Yard', 'tiles' => [$tile]];
        $catalog = ['expectedRevision' => 0, 'enabled' => true, 'cameras' => [$camera], 'grids' => [$grid]];
        $this->putJson($url, array_replace_recursive($catalog, ['cameras' => [['address' => 'rtsp://user:password@nvr.example.test']]]))->assertUnprocessable();
        $this->putJson($url, array_replace_recursive($catalog, ['grids' => [['tiles' => [['width' => 0.8]]]]]))->assertUnprocessable();
        $this->putJson($url, array_replace_recursive($catalog, ['grids' => [['tiles' => [['cameraId' => (string) Str::uuid()]]]]]))->assertUnprocessable();
        $this->putJson($url, $catalog)->assertOk()->assertJsonPath('revision', 1)->assertJsonPath('grids.0.tiles.0', $tile);
        $this->putJson($url, $catalog)->assertConflict();
        $catalog['expectedRevision'] = 1;
        $catalog['grids'][0]['name'] = 'Driveway';
        $this->putJson($url, $catalog)->assertOk()->assertJsonPath('revision', 2)->assertJsonPath('cameras.0.id', $camera['id']);
        Passport::actingAs($this->owner(), ['app:read', 'app:write']);
        $this->getJson($url)->assertOk()->assertJsonPath('cameras', [])->assertJsonPath('grids', []);
        $this->putJson($url, $catalog)->assertConflict();
        Passport::actingAs($owner, ['app:read']);
        $this->getJson($url)->assertOk()->assertJsonPath('grids.0.name', 'Driveway');
    }

    public function test_bootstrap_excludes_collections_and_opt_in_pages_detect_changes(): void
    {
        $user = $this->owner();
        Passport::actingAs($user, ['app:read', 'app:write']);
        $records = app(AppRecords::class);
        $links = [];
        for ($i = 0; $i < 5; $i++) {
            $links[] = $records->save($user, 'links', ['title' => 'Link '.$i, 'url' => 'https://example.test/'.$i]);
        }
        $bootstrap = $this->getJson('/api/v1/app?view=bootstrap')->assertOk()->assertJsonMissingPath('links')->assertJsonMissingPath('logs')->assertJsonPath('displayName', $user->name)->json();
        $this->getJson('/api/v1/app?view=bootstrap&include=links')->assertOk()->assertJsonCount(5, 'links')->assertJsonMissingPath('history')->assertJsonPath('accountId', $bootstrap['accountId']);
        $first = $this->getJson('/api/v1/app/links?pageSize=2')->assertOk()->assertJsonCount(2, 'items')->assertJsonPath('total', 5)->assertJsonPath('hasMore', true)->json();
        $second = $this->getJson('/api/v1/app/links?pageSize=2&page=2&expectedRevision='.$first['collectionRevision'])->assertOk()->assertJsonCount(2, 'items')->json();
        $this->assertEmpty(array_intersect(array_column($first['items'], 'id'), array_column($second['items'], 'id')));
        $this->putJson('/api/v1/app/links/'.$links[0]['id'], ['title' => 'Changed', 'url' => $links[0]['url'], 'expectedRevision' => 1])->assertOk();
        $this->getJson('/api/v1/app/links?pageSize=2&page=2&expectedRevision='.$first['collectionRevision'])->assertConflict();
        $this->deleteJson('/api/v1/app/links/'.$links[0]['id'], ['expectedRevision' => 1])->assertConflict();
        $this->deleteJson('/api/v1/app/links/'.$links[0]['id'], ['expectedRevision' => 2])->assertOk();
        $this->getJson('/api/v1/app/links?pageSize=101')->assertUnprocessable();
        $this->getJson('/api/v1/app?include=secret')->assertUnprocessable();
        $this->getJson('/api/v1/app')->assertOk()->assertJsonCount(4, 'links')->assertJsonPath('history', []);
    }

    public function test_browser_profiles_require_scope_and_revisions_and_exclude_credentials(): void
    {
        $user = $this->owner();
        Passport::actingAs($user, ['app:read']);
        $this->postJson('/api/v1/app/browser-profiles', ['name' => 'Research'])->assertForbidden();
        Passport::actingAs($user, ['app:read', 'app:write']);
        $this->postJson('/api/v1/app/browser-profiles', ['name' => 'Default'])->assertUnprocessable();
        $input = ['name' => 'Research', 'settings' => ['blockingEnabled' => true, 'exceptions' => ['https://example.test']]];
        $created = $this->postJson('/api/v1/app/browser-profiles', $input + ['cookies' => 'must not persist'])->assertCreated()->assertJsonPath('revision', 1)->assertJsonMissingPath('cookies')->json();
        $this->putJson('/api/v1/app/browser-profiles/'.$created['id'], $input + ['expectedRevision' => 1])->assertOk()->assertJsonPath('revision', 2);
        $this->deleteJson('/api/v1/app/browser-profiles/'.$created['id'], ['expectedRevision' => 1])->assertConflict();
        $this->postJson('/api/v1/app/browser-profiles', ['name' => 'Other', 'settings' => ['cookies' => 'private']])->assertUnprocessable();
        $this->postJson('/api/v1/app/browser-profiles', ['name' => 'Other', 'settings' => ['exceptions' => ['https://user:secret@example.test']]])->assertUnprocessable();
        Passport::actingAs($this->owner(), ['app:read', 'app:write']);
        $this->getJson('/api/v1/app/browser-profiles')->assertExactJson(['items' => []]);
        $this->putJson('/api/v1/app/browser-profiles/'.$created['id'], $input + ['expectedRevision' => 2])->assertNotFound();
        Passport::actingAs($user, ['app:read', 'app:write']);
        $this->deleteJson('/api/v1/app/browser-profiles/'.$created['id'], ['expectedRevision' => 2])->assertOk();
        $this->getJson('/api/v1/app/browser-profiles')->assertExactJson(['items' => []]);
    }

    public function test_empty_browser_profile_settings_keep_json_object_shape(): void
    {
        $user = $this->owner();
        Passport::actingAs($user, ['app:read', 'app:write']);
        $created = $this->postJson('/api/v1/app/browser-profiles', ['name' => 'Empty settings', 'settings' => (object) []])->assertCreated();
        $this->assertStringContainsString('"settings":{}', $created->getContent());
        $list = $this->getJson('/api/v1/app/browser-profiles')->assertOk();
        $this->assertStringContainsString('"settings":{}', $list->getContent());
        $this->putJson('/api/v1/app/browser-profiles/'.$created->json('id'), ['name' => 'Renamed', 'settings' => (object) [], 'expectedRevision' => 1])->assertOk();
        $this->getJson('/api/v1/app')->assertOk()->assertJsonPath('browserProfiles.0.name', 'Renamed');
    }

    public function test_history_rejects_auth_urls_and_strips_query_and_fragment(): void
    {
        Passport::actingAs($this->owner(), ['app:read', 'app:write']);
        foreach (['javascript:alert(1)', 'https://name:secret@example.test/', 'https://example.test/oauth/callback?code=secret'] as $url) {
            $this->postJson('/api/v1/app/history', ['url' => $url, 'source' => 'desktop'])->assertUnprocessable();
        }
        foreach (['https://example.test/remote#pair=SYNTHETIC_CAPSULE', 'https://example.test/remote#data=SYNTHETIC_CAPSULE', 'https://example.test/#access_token=secret', 'https://example.test/#%70air=secret', 'https://example.test/?pairing=secret', 'https://example.test/?token=secret'] as $url) {
            $this->postJson('/api/v1/app/history', ['url' => $url, 'source' => 'desktop'])->assertUnprocessable();
            $this->postJson('/api/v1/app/links', ['url' => $url, 'title' => 'Synthetic'])->assertUnprocessable();
        }
        $this->postJson('/api/v1/app/links', ['url' => 'https://example.test/board?view=team#section', 'title' => 'Synthetic'])->assertCreated()->assertJsonPath('url', 'https://example.test/board?view=team#section');
        $this->postJson('/api/v1/app/history', ['url' => 'https://example.test/docs?view=reference#section', 'source' => 'mobile', 'title' => 'Reference'])->assertCreated()->assertJsonPath('url', 'https://example.test/docs');
        $this->getJson('/api/v1/app/history')->assertJsonCount(1, 'items')->assertDontSee('secret');
        $visit = ['id' => (string) Str::uuid(), 'url' => 'https://example.test/retry', 'source' => 'desktop'];
        $first = $this->postJson('/api/v1/app/history', $visit)->assertCreated()->json('id');
        $this->postJson('/api/v1/app/history', $visit)->assertCreated()->assertJsonPath('id', $first);
        $this->getJson('/api/v1/app/history')->assertJsonCount(2, 'items');
    }

    public function test_notification_and_log_events_are_idempotent_and_keep_bounded_chat_text(): void
    {
        Passport::actingAs($this->owner(), ['app:read', 'app:write']);
        $payload = ['id' => (string) Str::uuid(), 'type' => 'chat.completed', 'title' => 'HOA fee schedule', 'body' => 'Drafted the reply to Craig.', 'hostName' => 'Build Mac', 'prompt' => 'PRIVATE PROMPT'];
        $first = $this->postJson('/api/v1/app/notifications', $payload)->assertCreated()->assertJsonPath('title', 'HOA fee schedule')->assertJsonPath('body', 'Drafted the reply to Craig.')->assertJsonPath('hostName', 'Build Mac')->assertDontSee('PRIVATE PROMPT')->json();
        $this->postJson('/api/v1/app/notifications', ['id' => (string) Str::uuid(), 'type' => 'review.required', 'title' => "bad\u{0007}title"])->assertUnprocessable();
        $this->postJson('/api/v1/app/notifications', $payload)->assertCreated()->assertJsonPath('id', $first['id']);
        $this->patchJson('/api/v1/app/notifications/'.$first['id'], ['read' => true])->assertOk()->assertJsonPath('read', true);
        $this->postJson('/api/v1/app/logs', ['id' => (string) Str::uuid(), 'event' => 'chat.completed', 'level' => 'info', 'message' => 'private transcript'])->assertCreated()->assertDontSee('private transcript');
        $this->postJson('/api/v1/app/logs', ['id' => (string) Str::uuid(), 'event' => 'secret', 'level' => 'info'])->assertUnprocessable();
        $this->getJson('/api/v1/app')->assertJsonCount(1, 'notifications')->assertJsonCount(1, 'logs');
    }

    public function test_push_registration_validates_destinations_and_never_claims_unconfigured_delivery(): void
    {
        Http::preventStrayRequests();
        $user = $this->owner();
        Passport::actingAs($user, ['app:read', 'app:write']);
        $device = (string) Str::uuid();
        $this->postJson('/api/v1/app/push-subscriptions', ['deviceId' => $device, 'platform' => 'web', 'endpoint' => 'https://127.0.0.1/private'])->assertUnprocessable();
        $subscription = $this->postJson('/api/v1/app/push-subscriptions', ['deviceId' => $device, 'platform' => 'apns', 'token' => str_repeat('a', 64), 'environment' => 'sandbox'])->assertOk()->assertJsonPath('configured', false)->assertDontSee(str_repeat('a', 64))->json();
        $this->postJson('/api/v1/app/notifications', ['id' => (string) Str::uuid(), 'type' => 'approval.required'])->assertCreated();
        $this->assertSame(1, DB::table('app_records')->where('kind', 'push-outbox')->count());
        $this->artisan('proteus:deliver-push')->assertSuccessful();
        Http::assertNothingSent();
        $this->deleteJson('/api/v1/app/push-subscriptions/'.$subscription['id'])->assertOk();
        $this->artisan('proteus:deliver-push')->assertSuccessful();
        $this->assertSame(0, DB::table('app_records')->where('kind', 'push-outbox')->count());
    }

    public function test_apns_registration_merges_relaunch_duplicates_without_touching_other_destinations(): void
    {
        Http::preventStrayRequests();
        $user = $this->owner();
        $other = $this->owner();
        $records = app(AppRecords::class);
        $token = str_repeat('a', 64);
        $registration = ['deviceId' => (string) Str::uuid(), 'platform' => 'apns', 'token' => $token, 'environment' => 'sandbox'];
        $first = $records->save($user, 'push-subscriptions', $registration);
        $second = $records->save($user, 'push-subscriptions', array_replace($registration, ['deviceId' => (string) Str::uuid(), 'token' => strtoupper($token)]));
        $production = $records->save($user, 'push-subscriptions', array_replace($registration, ['environment' => 'production']));
        $different = $records->save($user, 'push-subscriptions', array_replace($registration, ['deviceId' => (string) Str::uuid(), 'token' => str_repeat('b', 64)]));
        $foreign = $records->save($other, 'push-subscriptions', $registration);
        Passport::actingAs($user, ['app:read', 'app:write']);
        $this->postJson('/api/v1/app/notifications', ['eventId' => (string) Str::uuid(), 'type' => 'review.required'])->assertCreated();
        $this->assertSame(4, $records->query($user, 'push-outbox')->count());
        $newDevice = (string) Str::uuid();
        $merged = $this->postJson('/api/v1/app/push-subscriptions', array_replace($registration, ['deviceId' => strtoupper($newDevice)]))
            ->assertOk()->assertJsonPath('deviceId', $newDevice)->assertDontSee($token)->json('id');
        $this->assertContains($merged, [$first['id'], $second['id']]);
        $this->postJson('/api/v1/app/push-subscriptions', array_replace($registration, ['deviceId' => $newDevice]))->assertOk()->assertJsonPath('id', $merged);
        $this->assertSame(3, $records->query($user, 'push-subscriptions')->count());
        $this->assertSame(3, $records->query($user, 'push-outbox')->count());
        foreach ([$production, $different] as $preserved) {
            $this->assertTrue($records->query($user, 'push-subscriptions')->where('id', $preserved['id'])->exists());
        }
        $this->assertTrue($records->query($other, 'push-subscriptions')->where('id', $foreign['id'])->exists());
        Http::assertNothingSent();
    }

    public function test_configured_push_uses_generic_payload_and_cleans_expired_subscription(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'proteus-test-push-');
        $key = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
        openssl_pkey_export($key, $pem);
        file_put_contents($path, $pem);
        try {
            config(['push.apns_key_path' => $path, 'push.apns_key_id' => 'SYNTHETIC', 'push.apns_team_id' => 'TEAM', 'push.apns_topic' => 'test.proteus']);
            Http::fake(['api.sandbox.push.apple.com/*' => Http::response([], 410)]);
            $service = app(PushDelivery::class);
            $this->assertSame('expired', $service->deliver(['platform' => 'apns', 'environment' => 'sandbox', 'token' => str_repeat('a', 64)]));
            Http::assertSent(fn ($request) => $request['aps']['alert']['title'] === 'Proteus' && ! isset($request['chatId']) && $request->hasHeader('apns-push-type', 'alert'));
        } finally {
            unlink($path);
        }
    }

    public function test_push_worker_routes_each_computers_event_without_private_chat_content(): void
    {
        Http::preventStrayRequests();
        $path = tempnam(sys_get_temp_dir(), 'proteus-test-push-');
        $key = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
        openssl_pkey_export($key, $pem);
        file_put_contents($path, $pem);
        try {
            config(['push.apns_key_path' => $path, 'push.apns_key_id' => 'SYNTHETIC', 'push.apns_team_id' => 'TEAM', 'push.apns_topic' => 'org.proteusapp.review.proteus']);
            Http::fake(['api.sandbox.push.apple.com/*' => Http::response([], 200)]);
            $user = $this->owner();
            Passport::actingAs($user, ['app:read', 'app:write']);
            $this->postJson('/api/v1/app/push-subscriptions', ['deviceId' => (string) Str::uuid(), 'platform' => 'apns', 'token' => str_repeat('b', 64), 'environment' => 'sandbox'])->assertOk();
            $events = [];
            foreach (['personal', 'work', 'linux', 'windows'] as $computer) {
                $event = ['eventId' => (string) Str::uuid(), 'hostId' => (string) Str::uuid(), 'chatId' => 'chat-'.$computer, 'scheduleId' => 'schedule-'.$computer, 'type' => 'review.required'];
                $events[] = $event;
                $this->postJson('/api/v1/app/notifications', $event + ['prompt' => 'PRIVATE PROMPT', 'title' => 'Fee schedule '.$computer, 'body' => 'Needs your review', 'hostName' => 'Mac '.$computer, 'url' => 'https://private.test/'])->assertCreated();
                $this->postJson('/api/v1/app/notifications', $event)->assertCreated();
            }
            $this->assertSame(4, DB::table('app_records')->where('kind', 'push-outbox')->count(), 'Replayed host events do not enqueue duplicate alerts');
            $this->artisan('proteus:deliver-push')->assertSuccessful();
            Http::assertSentCount(4);
            foreach ($events as $event) {
                Http::assertSent(fn ($request) => $request['hostId'] === $event['hostId'] && $request['chatId'] === $event['chatId'] && $request['scheduleId'] === $event['scheduleId'] && $request['notificationId'] === $event['eventId'] && $request->hasHeader('apns-topic', 'org.proteusapp.review.proteus') && $request->hasHeader('apns-collapse-id', hash('sha256', $event['eventId'])) && ! str_contains($request->body(), 'PRIVATE') && ! isset($request['url']) && str_starts_with($request['aps']['alert']['title'], 'Fee schedule ') && $request['aps']['alert']['body'] === 'Needs your review' && str_starts_with($request['aps']['alert']['subtitle'], 'Mac '));
            }
            $this->assertSame(0, DB::table('app_records')->where('kind', 'push-outbox')->count());
        } finally {
            unlink($path);
        }
    }

    public function test_life_answer_push_is_immediate_and_replay_keeps_its_exact_chat_and_acceptance_time(): void
    {
        Http::preventStrayRequests();
        $path = tempnam(sys_get_temp_dir(), 'proteus-test-push-');
        $key = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
        openssl_pkey_export($key, $pem);
        file_put_contents($path, $pem);
        $workerLock = Cache::lock('proteus-push-delivery', 1200);
        try {
            config(['push.apns_key_path' => $path, 'push.apns_key_id' => 'SYNTHETIC', 'push.apns_team_id' => 'TEAM', 'push.apns_topic' => 'org.proteusapp.review.proteus']);
            Http::fake(['api.sandbox.push.apple.com/*' => Http::response([], 200)]);
            $user = $this->owner();
            Passport::actingAs($user, ['app:read', 'app:write']);
            $this->postJson('/api/v1/app/push-subscriptions', ['deviceId' => (string) Str::uuid(), 'platform' => 'apns', 'token' => str_repeat('d', 64), 'environment' => 'sandbox'])->assertOk();
            $event = ['eventId' => (string) Str::uuid(), 'type' => 'life.answer', 'requestId' => (string) Str::uuid(), 'hostId' => (string) Str::uuid(), 'chatId' => (string) Str::uuid(), 'title' => 'Iceland', 'body' => 'The capital is Reykjavík.', 'sound' => false];
            $this->assertTrue($workerLock->get());

            $saved = $this->postJson('/api/v1/app/notifications', $event + ['pushAcceptedAt' => 1])->assertCreated()->json();

            $this->assertIsInt($saved['pushAcceptedAt']);
            $this->assertGreaterThan(1, $saved['pushAcceptedAt']);
            Http::assertSentCount(1);
            Http::assertSent(fn ($request) => $request['type'] === 'life.answer' && $request['hostId'] === $event['hostId'] && $request['chatId'] === $event['chatId'] && $request['requestId'] === $event['requestId'] && $request['notificationId'] === $event['eventId'] && $request['aps']['thread-id'] === $event['chatId'] && $request['aps']['alert']['body'] === $event['body'] && ! isset($request['aps']['sound']) && $request->hasHeader('apns-id', $event['eventId']) && $request->hasHeader('apns-collapse-id', hash('sha256', $event['eventId'])));
            $this->assertDatabaseCount('app_records', 2);
            $this->patchJson('/api/v1/app/notifications/'.$saved['id'], ['read' => true])->assertOk();
            $this->postJson('/api/v1/app/notifications', $event)->assertCreated()->assertJsonPath('id', $saved['id'])->assertJsonPath('read', true)->assertJsonPath('pushAcceptedAt', $saved['pushAcceptedAt']);
            foreach (['hostId', 'chatId', 'requestId'] as $field) {
                $this->postJson('/api/v1/app/notifications', array_replace($event, [$field => (string) Str::uuid()]))->assertConflict();
            }
            $this->postJson('/api/v1/app/notifications', array_replace($event, ['type' => 'chat.completed']))->assertConflict();
            Http::assertSentCount(1);
        } finally {
            $workerLock->release();
            unlink($path);
        }
    }

    public function test_life_answer_requires_binding_and_app_scope_without_exposing_another_accounts_receipt(): void
    {
        Http::preventStrayRequests();
        $user = $this->owner();
        $event = ['eventId' => (string) Str::uuid(), 'type' => 'life.answer', 'requestId' => (string) Str::uuid(), 'hostId' => (string) Str::uuid(), 'chatId' => (string) Str::uuid()];
        Passport::actingAs($user, ['app:read']);
        $this->postJson('/api/v1/app/notifications', $event)->assertForbidden();
        Passport::actingAs($user, ['app:read', 'app:write']);
        foreach (['requestId', 'hostId', 'chatId'] as $field) {
            $invalid = $event;
            unset($invalid[$field]);
            $this->postJson('/api/v1/app/notifications', $invalid)->assertUnprocessable()->assertJsonValidationErrors($field);
        }
        $this->assertDatabaseCount('app_records', 0);
        $saved = $this->postJson('/api/v1/app/notifications', $event)->assertCreated()->assertJsonMissingPath('pushAcceptedAt')->json();
        Passport::actingAs($this->owner(), ['app:read', 'app:write']);

        $this->getJson('/api/v1/app')->assertJsonCount(0, 'notifications');
        $this->patchJson('/api/v1/app/notifications/'.$saved['id'], ['read' => true])->assertNotFound();
        $other = $this->postJson('/api/v1/app/notifications', $event)->assertCreated()->json();

        $this->assertNotSame($saved['id'], $other['id']);
        Http::assertNothingSent();
    }

    public function test_life_action_destinations_are_account_bound_immutable_and_have_no_paths(): void
    {
        $user = $this->owner();
        Passport::actingAs($user, ['app:read', 'app:write']);
        $account = hash_hmac('sha256', 'proteus-life:'.$user->id, config('app.key'));
        $event = ['eventId' => (string) Str::uuid(), 'type' => 'life.answer', 'requestId' => (string) Str::uuid(), 'hostId' => (string) Str::uuid(), 'chatId' => (string) Str::uuid()];
        $event['destination'] = ['kind' => 'document', 'accountId' => $account, 'hostId' => $event['hostId'], 'documentId' => (string) Str::uuid()];
        $saved = $this->postJson('/api/v1/app/notifications', $event)->assertCreated()->json();
        $this->assertSame($event['destination'], $saved['destination']);
        $other = $event;
        $other['destination']['documentId'] = (string) Str::uuid();
        $this->postJson('/api/v1/app/notifications', $other)->assertConflict();
        $other = $event;
        $other['destination']['accountId'] = str_repeat('f', 64);
        $this->postJson('/api/v1/app/notifications', $other)->assertConflict();
        $other = $event;
        $other['destination']['file'] = '/private/vault/note.md';
        $this->postJson('/api/v1/app/notifications', $other)->assertUnprocessable();
    }

    public function test_life_answer_keeps_unavailable_delivery_pending_and_never_replays_an_uncertain_send(): void
    {
        $user = $this->owner();
        Passport::actingAs($user, ['app:read', 'app:write']);
        $this->postJson('/api/v1/app/push-subscriptions', ['deviceId' => (string) Str::uuid(), 'platform' => 'apns', 'token' => str_repeat('d', 64), 'environment' => 'sandbox'])->assertOk();
        $records = app(AppRecords::class);
        $push = \Mockery::mock(PushDelivery::class, [$records])->makePartial();
        $push->shouldReceive('deliver')->once()->andReturn('unavailable');
        $push->shouldReceive('deliver')->once()->andReturn('uncertain');
        $this->instance(PushDelivery::class, $push);
        $event = ['eventId' => (string) Str::uuid(), 'type' => 'life.answer', 'requestId' => (string) Str::uuid(), 'hostId' => (string) Str::uuid(), 'chatId' => (string) Str::uuid()];

        $saved = $this->postJson('/api/v1/app/notifications', $event)->assertCreated()->assertJsonMissingPath('pushAcceptedAt')->json();

        $this->assertSame('pending', $records->all($user, 'push-outbox')[0]['state']);
        $this->artisan('proteus:deliver-push')->assertSuccessful();
        $this->assertSame('uncertain', $records->all($user, 'push-outbox')[0]['state']);
        $this->postJson('/api/v1/app/notifications', $event)->assertCreated()->assertJsonPath('id', $saved['id'])->assertJsonMissingPath('pushAcceptedAt');
        $this->artisan('proteus:deliver-push')->assertSuccessful();
        $this->assertCount(1, $records->all($user, 'push-outbox'));
    }

    public function test_life_answer_recipient_lock_defers_delivery_and_silent_answers_never_alert(): void
    {
        $user = $this->owner();
        Passport::actingAs($user, ['app:read', 'app:write']);
        $this->postJson('/api/v1/app/push-subscriptions', ['deviceId' => (string) Str::uuid(), 'platform' => 'apns', 'token' => str_repeat('d', 64), 'environment' => 'sandbox'])->assertOk();
        $records = app(AppRecords::class);
        $push = \Mockery::mock(PushDelivery::class, [$records])->makePartial();
        $push->shouldReceive('deliver')->once()->andReturn('accepted');
        $this->instance(PushDelivery::class, $push);
        $event = ['eventId' => (string) Str::uuid(), 'type' => 'life.answer', 'requestId' => (string) Str::uuid(), 'hostId' => (string) Str::uuid(), 'chatId' => (string) Str::uuid()];
        $notification = $records->save($user, 'notifications', $event);
        $push->enqueue($user, $notification);
        $row = $records->all($user, 'push-outbox')[0];
        $lock = Cache::lock('proteus-push-item-'.$row['id'], 120);
        $this->assertTrue($lock->get());
        try {
            $this->postJson('/api/v1/app/notifications', $event)->assertCreated()->assertJsonMissingPath('pushAcceptedAt');
            $this->assertSame('pending', $records->all($user, 'push-outbox')[0]['state']);
        } finally {
            $lock->release();
        }
        $this->artisan('proteus:deliver-push')->assertSuccessful();
        $accepted = $records->all($user, 'notifications')[0]['pushAcceptedAt'];
        $this->postJson('/api/v1/app/notifications', $event)->assertCreated()->assertJsonPath('pushAcceptedAt', $accepted);
        $this->postJson('/api/v1/app/notifications', array_replace($event, ['eventId' => (string) Str::uuid(), 'silent' => true]))->assertCreated()->assertJsonMissingPath('pushAcceptedAt');
        $this->assertCount(0, $records->all($user, 'push-outbox'));
    }

    public function test_resolved_approval_cannot_be_reopened_or_realerted_by_replayed_host_events(): void
    {
        Passport::actingAs($this->owner(), ['app:read', 'app:write']);
        $this->postJson('/api/v1/app/push-subscriptions', ['deviceId' => (string) Str::uuid(), 'platform' => 'apns', 'token' => str_repeat('b', 64), 'environment' => 'sandbox'])->assertOk();
        $event = ['eventId' => (string) Str::uuid(), 'hostId' => (string) Str::uuid(), 'chatId' => 'synthetic', 'type' => 'review.required', 'requestId' => 'permission-one', 'requestKind' => 'permission', 'title' => 'Approval required · Fixture'];
        $saved = $this->postJson('/api/v1/app/notifications', $event)->assertCreated()->json();
        $this->postJson('/api/v1/app/notifications', array_replace($event, ['eventId' => (string) Str::uuid()]))->assertCreated()->assertJsonPath('id', $saved['id']);
        $resolved = now()->toIso8601String();
        $this->postJson('/api/v1/app/notifications', array_replace($event, ['requestId' => 'different-permission', 'resolvedAt' => $resolved]))->assertConflict();
        $this->postJson('/api/v1/app/notifications', $event + ['readAt' => $resolved, 'resolvedAt' => $resolved, 'silent' => true])->assertCreated()->assertJsonPath('resolvedAt', $resolved)->assertJsonPath('read', true);
        $this->postJson('/api/v1/app/notifications', $event + ['silent' => false])->assertCreated()->assertJsonPath('resolvedAt', $resolved)->assertJsonPath('silent', true);
        $this->artisan('proteus:deliver-push')->assertSuccessful();
        $this->assertSame(0, DB::table('app_records')->where('kind', 'push-outbox')->count());
        $this->assertSame(1, DB::table('app_records')->where('kind', 'notifications')->count());
        $this->postJson('/api/v1/app/notifications', ['eventId' => (string) Str::uuid(), 'hostId' => $event['hostId'], 'chatId' => 'synthetic', 'type' => 'chat.completed'])->assertCreated()->assertJsonPath('silent', null);
        $this->assertSame(1, DB::table('app_records')->where('kind', 'push-outbox')->count(), 'Completion alerts remain enabled');
    }

    public function test_uncertain_push_is_not_replayed_and_does_not_starve_later_completion(): void
    {
        $user = $this->owner();
        Passport::actingAs($user, ['app:read', 'app:write']);
        $this->postJson('/api/v1/app/push-subscriptions', ['deviceId' => (string) Str::uuid(), 'platform' => 'apns', 'token' => str_repeat('c', 64), 'environment' => 'sandbox'])->assertOk();
        $mock = \Mockery::mock(PushDelivery::class, [app(AppRecords::class)])->makePartial();
        $mock->shouldReceive('deliver')->once()->andReturn('uncertain');
        $mock->shouldReceive('deliver')->once()->andReturn('accepted');
        $this->instance(PushDelivery::class, $mock);
        // Enqueue through the real service: the mocked boundary only controls
        // the irreversible provider outcome, not persistence or worker logic.
        $records = app(AppRecords::class);
        $push = new PushDelivery($records);
        $first = $records->save($user, 'notifications', ['eventId' => (string) Str::uuid(), 'type' => 'review.required']);
        $push->enqueue($user, $first);
        $this->artisan('proteus:deliver-push')->assertSuccessful();
        $this->artisan('proteus:deliver-push')->assertSuccessful();
        $second = $records->save($user, 'notifications', ['eventId' => (string) Str::uuid(), 'type' => 'chat.completed']);
        $push->enqueue($user, $second);
        $this->artisan('proteus:deliver-push --limit=1')->assertSuccessful();
        $outbox = $records->all($user, 'push-outbox');
        $this->assertCount(1, $outbox);
        $this->assertSame('uncertain', $outbox[0]['state']);
        $this->assertSame($first['id'], $outbox[0]['notificationId']);
        $records->save($user, 'notifications', ['eventId' => $first['eventId'], 'type' => 'review.required', 'readAt' => now()->toIso8601String()], $first['id']);
        $this->artisan('proteus:deliver-push')->assertSuccessful();
        $this->assertCount(0, $records->all($user, 'push-outbox'), 'Read uncertain receipts retire without another provider request');
    }

    public function test_website_notifications_preserve_safe_origin_and_reject_owner_references(): void
    {
        Passport::actingAs($this->owner(), ['app:read', 'app:write']);
        $event = ['id' => (string) Str::uuid(), 'hostId' => (string) Str::uuid(), 'type' => 'website.notification', 'origin' => 'https://messages.example.test:8443', 'title' => 'A website message', 'body' => 'The site supplied this text', 'sound' => false, 'silent' => false, 'browserIssue' => ['tabId' => 'PRIVATE-TAB', 'profileId' => 'PRIVATE-PROFILE'], 'url' => 'https://messages.example.test/private'];
        $first = $this->postJson('/api/v1/app/notifications', $event)->assertCreated()->assertJsonPath('eventId', $event['id'])->assertJsonPath('origin', $event['origin'])->assertJsonPath('sound', false)->assertJsonMissingPath('browserIssue')->assertJsonMissingPath('url')->json();
        $this->postJson('/api/v1/app/notifications', $event)->assertCreated()->assertJsonPath('id', $first['id']);
        foreach (['https://user:secret@example.test', 'https://example.test/path', 'https://example.test?token=secret', 'https://example.test#fragment', 'file:///private', 'https://example .test'] as $origin) {
            $this->postJson('/api/v1/app/notifications', array_replace($event, ['id' => (string) Str::uuid(), 'origin' => $origin]))->assertUnprocessable();
        }
        $this->getJson('/api/v1/app')->assertJsonCount(1, 'notifications');
        Passport::actingAs($this->owner(), ['app:read', 'app:write']);
        $this->getJson('/api/v1/app')->assertJsonCount(0, 'notifications');
    }

    public function test_website_push_keeps_site_sound_choice_and_suppressed_events_do_not_alert(): void
    {
        Http::preventStrayRequests();
        $path = tempnam(sys_get_temp_dir(), 'proteus-test-push-');
        $key = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
        openssl_pkey_export($key, $pem);
        file_put_contents($path, $pem);
        try {
            config(['push.apns_key_path' => $path, 'push.apns_key_id' => 'SYNTHETIC', 'push.apns_team_id' => 'TEAM', 'push.apns_topic' => 'org.proteusapp.review.proteus']);
            Http::fake(['api.sandbox.push.apple.com/*' => Http::response([], 200)]);
            Passport::actingAs($this->owner(), ['app:read', 'app:write']);
            $this->postJson('/api/v1/app/push-subscriptions', ['deviceId' => (string) Str::uuid(), 'platform' => 'apns', 'token' => str_repeat('c', 64), 'environment' => 'sandbox'])->assertOk();
            $event = ['id' => (string) Str::uuid(), 'hostId' => (string) Str::uuid(), 'type' => 'website.notification', 'origin' => 'https://messages.example.test', 'title' => 'Website message', 'sound' => false];
            $this->postJson('/api/v1/app/notifications', $event)->assertCreated();
            $this->postJson('/api/v1/app/notifications', $event)->assertCreated();
            $this->postJson('/api/v1/app/notifications', array_replace($event, ['id' => (string) Str::uuid(), 'silent' => true]))->assertCreated();
            $this->assertSame(1, DB::table('app_records')->where('kind', 'push-outbox')->count());
            $this->artisan('proteus:deliver-push')->assertSuccessful();
            Http::assertSentCount(1);
            Http::assertSent(fn ($request) => $request['type'] === 'website.notification' && $request['notificationId'] === $event['id'] && $request['hostId'] === $event['hostId'] && ! isset($request['aps']['sound']) && ! isset($request['origin']) && ! isset($request['tabId']));
            $push = app(PushDelivery::class);
            $this->assertSame('obsolete', $push->deliver(['platform' => 'apns'], $event + ['createdAt' => now()->subMinutes(6)->toIso8601String()]));
            $this->assertSame('obsolete', $push->deliver(['platform' => 'apns'], $event + ['silent' => true]));
            Http::assertSentCount(1);
        } finally {
            unlink($path);
        }
    }

    public function test_delayed_chat_upload_preserves_event_age_and_does_not_replay_push(): void
    {
        Http::preventStrayRequests();
        Passport::actingAs($this->owner(), ['app:read', 'app:write']);
        $occurred = now()->subDays(2)->toIso8601String();
        $event = ['id' => (string) Str::uuid(), 'hostId' => (string) Str::uuid(), 'type' => 'chat.completed', 'createdAt' => $occurred];
        $saved = $this->postJson('/api/v1/app/notifications', $event)->assertCreated()->assertJsonPath('occurredAt', $occurred)->json();
        $push = app(PushDelivery::class);
        $this->assertSame('obsolete', $push->deliver(['platform' => 'apns'], $saved));
        $this->assertSame('obsolete', $push->deliver(['platform' => 'apns'], ['type' => 'approval.requested', 'createdAt' => now()->subMinutes(6)->toIso8601String()]));
        $this->assertSame('obsolete', $push->deliver(['platform' => 'apns'], ['type' => 'chat.completed', 'createdAt' => now()->toIso8601String(), 'readAt' => now()->toIso8601String()]));
        Http::assertNothingSent();
    }

    public function test_push_outbox_drops_deleted_notifications_without_revoking_the_phone(): void
    {
        Http::preventStrayRequests();
        $user = $this->owner();
        Passport::actingAs($user, ['app:read', 'app:write']);
        $this->postJson('/api/v1/app/push-subscriptions', ['deviceId' => (string) Str::uuid(), 'platform' => 'apns', 'token' => str_repeat('c', 64), 'environment' => 'sandbox'])->assertOk();
        $this->postJson('/api/v1/app/notifications', ['eventId' => (string) Str::uuid(), 'type' => 'chat.completed'])->assertCreated();
        DB::table('app_records')->where('kind', 'notifications')->delete();
        $this->artisan('proteus:deliver-push')->assertSuccessful();
        Http::assertNothingSent();
        $this->assertSame(0, DB::table('app_records')->where('kind', 'push-outbox')->count());
        $this->assertSame(1, DB::table('app_records')->where('kind', 'push-subscriptions')->count());
    }

    public function test_browsing_and_engine_room_require_strong_session_and_render_shell(): void
    {
        $this->withoutVite();
        $this->get('/team')->assertRedirect('/login');
        $this->signedIn($this->owner());
        foreach (['/team', '/browser-home', '/engine-room'] as $path) {
            $this->get($path)->assertOk()->assertSee('Engine Room')->assertSee('Team Tools')->assertDontSee('Your agent control room');
        }
        $this->getJson('/app-api')->assertConflict();
    }

    public function test_history_preserves_actual_visit_time_and_device_without_rewriting_older_records(): void
    {
        Passport::actingAs($this->owner(), ['app:read', 'app:write']);
        $visit = ['url' => 'https://example.test/history', 'source' => 'desktop', 'visitedAt' => '2026-09-01T18:30:00.000Z', 'deviceId' => (string) Str::uuid(), 'deviceName' => 'Studio workstation'];
        $this->postJson('/api/v1/app/history', $visit)->assertCreated()->assertJsonPath('visitedAt', $visit['visitedAt'])->assertJsonPath('deviceId', $visit['deviceId'])->assertJsonPath('deviceName', 'Studio workstation');
        foreach (['visitedAt' => 'invalid', 'deviceId' => 'not-a-uuid', 'deviceName' => str_repeat('a', 101)] as $key => $invalid) {
            $this->postJson('/api/v1/app/history', array_replace($visit, [$key => $invalid]))->assertUnprocessable();
        }
        $this->postJson('/api/v1/app/history', ['url' => 'https://example.test/legacy', 'source' => 'web'])->assertCreated()->assertJsonMissingPath('visitedAt')->assertJsonMissingPath('deviceName');
        $this->getJson('/api/v1/app/history')->assertJsonCount(2, 'items');
    }

    public function test_history_is_bounded_and_schedule_push_is_opt_in(): void
    {
        $user = $this->owner();
        $records = app(AppRecords::class);
        for ($i = 0; $i < 503; $i++) {
            $records->save($user, 'history', ['url' => 'https://example.test/'.$i, 'source' => 'web']);
        }
        $this->assertCount(500, $records->all($user, 'history'));
        Passport::actingAs($user, ['app:read', 'app:write']);
        $this->postJson('/api/v1/app/push-subscriptions', ['deviceId' => (string) Str::uuid(), 'platform' => 'apns', 'token' => str_repeat('b', 64), 'environment' => 'sandbox'])->assertOk();
        $this->postJson('/api/v1/app/notifications', ['id' => (string) Str::uuid(), 'type' => 'schedule.completed'])->assertCreated();
        $this->assertSame(0, DB::table('app_records')->where('kind', 'push-outbox')->count());
    }

    public function test_schedule_errors_keep_severity_correlation_and_owner_isolation_without_request_secrets(): void
    {
        Passport::actingAs($this->owner(), ['app:read', 'app:write']);
        $eventId = (string) Str::uuid();
        $correlationId = (string) Str::uuid();
        $payload = ['eventId' => $eventId, 'type' => 'schedule.error', 'scheduleId' => 'synthetic-workflow', 'level' => 'error', 'action' => 'save', 'code' => 'SCHEDULE_EXECUTION_UNSUPPORTED', 'correlationId' => $correlationId, 'body' => 'The selected runtime cannot enforce the required policy.', 'prompt' => 'PRIVATE PROMPT', 'arguments' => ['secret' => 'PRIVATE ARGUMENT']];

        $saved = $this->postJson('/api/v1/app/notifications', $payload)->assertCreated()->assertJsonPath('level', 'error')->assertJsonPath('correlationId', $correlationId)->assertJsonPath('scheduleId', 'synthetic-workflow')->assertDontSee('PRIVATE PROMPT')->assertDontSee('PRIVATE ARGUMENT')->json();
        $this->postJson('/api/v1/app/notifications', $payload)->assertCreated()->assertJsonPath('id', $saved['id']);
        $this->getJson('/api/v1/app')->assertJsonCount(1, 'notifications')->assertJsonPath('notifications.0.level', 'error');
        $this->postJson('/api/v1/app/notifications', array_replace($payload, ['eventId' => (string) Str::uuid(), 'level' => 'info']))->assertUnprocessable()->assertJsonValidationErrors('level');

        Passport::actingAs(User::factory()->create(), ['app:read', 'app:write']);
        $this->getJson('/api/v1/app')->assertJsonCount(0, 'notifications');
    }
}

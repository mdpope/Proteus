<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\CreatesBrain;
use Tests\TestCase;

class BrowserInstantMessagesTest extends TestCase
{
    use CreatesBrain, LazilyRefreshDatabase;

    private function browser(User $user): static
    {
        return $this->signedIn($user)->withHeader('X-Proteus-Account', hash_hmac('sha256', 'proteus-browser:'.$user->id, config('app.key')));
    }

    public function test_two_web_users_exchange_a_message_and_find_history_after_sign_in(): void
    {
        $this->withoutVite();
        $keyring = tempnam(dirname(base_path()), 'test-im-browser-');
        try {
            chmod($keyring, 0600);
            file_put_contents($keyring, json_encode(['active' => 'v1', 'keys' => ['v1' => base64_encode(random_bytes(32))]]));
            config(['services.instant_messages' => ['enabled' => true, 'provider' => 'keyring', 'keyring_path' => $keyring]]);
            $alice = $this->owner();
            $bob = $this->owner();
            $this->browser($alice)->get('/instant-messages')->assertRedirect(route('life.features'));
            $this->get('/life/features')->assertOk()->assertDontSee('data-shell-nav="instant-messages"', false);
            foreach ([$alice, $bob] as $user) {
                $this->browser($user)->putJson('/app-api/im/settings', ['enabled' => true])->assertOk();
                $this->get('/instant-messages')->assertOk()->assertSee('data-shell-nav="instant-messages"', false);
            }
            $this->browser($alice)->postJson('/app-api/im/friends', ['email' => $bob->email])->assertOk();
            $invitation = $this->browser($bob)->getJson('/app-api/im/friends')->assertOk()->json('items.0.id');
            $this->postJson("/app-api/im/friends/$invitation/accept")->assertOk();
            $peer = $this->browser($alice)->getJson('/app-api/im/friends')->assertOk()->json('items.0.accountId');
            $id = $this->postJson('/app-api/im/conversations', ['type' => 'direct', 'memberIds' => [$peer]])->assertCreated()->json('id');
            $body = 'Synthetic two-account delivery';
            $this->postJson("/app-api/im/conversations/$id/messages", ['id' => (string) Str::uuid(), 'body' => $body])->assertCreated();
            $this->assertStringNotContainsString($body, DB::table('im_messages')->value('body'));
            $this->flushSession();
            $this->browser($bob)->getJson("/app-api/im/conversations/$id/messages")->assertOk()->assertJsonPath('items.0.body', $body);
            $this->withHeader('X-Proteus-Account', str_repeat('0', 64))->getJson("/app-api/im/conversations/$id/messages")->assertConflict();
            $this->browser($bob)->putJson('/app-api/im/settings', ['enabled' => false])->assertOk();
            $this->getJson("/app-api/im/conversations/$id/messages")->assertForbidden();
        } finally {
            unlink($keyring);
        }
    }
}

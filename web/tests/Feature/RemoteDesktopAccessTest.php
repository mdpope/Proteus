<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Laravel\Passport\Passport;
use Tests\TestCase;

class RemoteDesktopAccessTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const API = '/api/v1/app/remote-desktop';

    public function test_remote_desktop_attempts_have_their_own_minute_limit(): void
    {
        config(['services.remote_desktop.access_enabled' => true]);
        Passport::actingAs(User::factory()->create(), ['app:read', 'app:write']);
        $sessions = self::API.'/devices/'.Str::uuid().'/sessions';

        for ($request = 0; $request < 25; $request++) {
            $this->getJson(self::API)->assertOk();
        }
        for ($attempt = 0; $attempt < 60; $attempt++) {
            $this->postJson($sessions)->assertUnprocessable()->assertJsonValidationErrors('client');
        }

        $this->postJson($sessions)->assertTooManyRequests()->assertHeader('Retry-After');
        $this->getJson(self::API)->assertOk();
        $this->travel(61)->seconds();
        $this->postJson($sessions)->assertUnprocessable()->assertJsonValidationErrors('client');
    }

    public function test_a_windows_owner_gets_only_a_companion_for_its_enrolled_platform(): void
    {
        config([
            'services.remote_desktop.access_enabled' => true,
            'services.remote_desktop.gateway_url' => 'http://127.0.0.1:14420',
            'services.remote_desktop.gateway_secret' => str_repeat('s', 64),
            'services.remote_desktop.public_origin' => 'https://meshcentral.example',
        ]);
        Http::preventStrayRequests();
        Http::fake(['http://127.0.0.1:14420/admin/enroll' => Http::response(['agentTicket' => 'agent-ticket', 'nodes' => []])]);
        Passport::actingAs(User::factory()->create(), ['app:read', 'app:write']);
        $header = ['X-Proteus-Desktop-Key' => str_repeat('a', 64)];
        $device = $this->postJson(self::API.'/devices', ['installationId' => (string) Str::uuid(), 'name' => 'Windows laptop', 'platform' => 'win32'], $header)->json('id');
        $base = self::API.'/devices/'.$device;
        $this->putJson($base.'/sharing', ['mode' => 'attended', 'expectedRevision' => 1], $header)->assertOk();

        $this->postJson($base.'/agent', ['architecture' => 'darwin-arm64'], $header)->assertUnprocessable()
            ->assertJsonPath('message', 'Choose an agent for the enrolled computer platform.');
        $this->postJson($base.'/agent', ['architecture' => 'win32-x64'], $header)->assertOk()
            ->assertJsonPath('agentUrl', 'https://meshcentral.example/proteus/agent?arch=win32-x64&t=agent-ticket');
        Http::assertSentCount(1);
    }

    public function test_access_is_closed_by_default_and_requires_a_verified_life_account(): void
    {
        $this->getJson(self::API)->assertUnauthorized();
        Passport::actingAs(User::factory()->create(), ['app:read']);
        $this->getJson(self::API)->assertServiceUnavailable();
        config(['services.remote_desktop.access_enabled' => true]);
        Passport::actingAs(User::factory()->unverified()->create(), ['app:read', 'app:write']);
        $this->getJson(self::API)->assertForbidden();
        Passport::actingAs(User::factory()->create(), ['brain:read']);
        $this->getJson(self::API)->assertForbidden();
    }

    public function test_sharing_starts_off_and_only_the_current_enrolled_installation_can_enable_it(): void
    {
        config(['services.remote_desktop.access_enabled' => true]);
        $owner = User::factory()->create();
        Passport::actingAs($owner, ['app:read', 'app:write']);
        $key = bin2hex(random_bytes(32));
        $input = ['installationId' => (string) Str::uuid(), 'name' => 'Test desktop', 'platform' => 'darwin'];
        $this->postJson(self::API.'/devices', $input)->assertForbidden();
        $response = $this->postJson(self::API.'/devices', $input + ['sharingMode' => 'managed', 'transportNode' => 'injected'], ['X-Proteus-Desktop-Key' => $key])
            ->assertOk()->assertJsonPath('sharingMode', 'off')->assertJsonMissingPath('transportNode')->assertJsonMissingPath('installation_key_hash');
        $device = $response->json('id');
        $header = ['X-Proteus-Desktop-Key' => $key];
        $this->assertDatabaseHas('remote_desktop_devices', ['id' => $device, 'installation_key_hash' => hash('sha256', $key)]);
        $this->postJson(self::API.'/devices', $input, $header)->assertOk()->assertJsonPath('id', $device);
        $this->assertDatabaseCount('remote_desktop_devices', 1);
        $sharing = self::API.'/devices/'.$device.'/sharing';
        $this->putJson($sharing, ['mode' => 'managed', 'expectedRevision' => 1], ['X-Proteus-Desktop-Key' => bin2hex(random_bytes(32))])->assertForbidden();
        $this->putJson($sharing, ['mode' => 'managed', 'expectedRevision' => 1, 'expectedAccountId' => str_repeat('a', 64)], $header)->assertConflict();
        $this->putJson($sharing, ['mode' => 'managed', 'expectedRevision' => 1], $header)->assertOk()->assertJsonPath('sharingMode', 'managed')->assertJsonPath('revision', 2);
        $this->putJson($sharing, ['mode' => 'off', 'expectedRevision' => 1], $header)->assertConflict();
        Passport::actingAs(User::factory()->create(), ['app:read', 'app:write']);
        $this->putJson($sharing, ['mode' => 'off', 'expectedRevision' => 2], $header)->assertNotFound();
        $this->getJson(self::API)->assertExactJson(['owned' => [], 'shared' => [], 'invitations' => []]);
    }

    public function test_only_the_named_viewer_can_accept_and_only_the_owner_can_revoke(): void
    {
        config(['services.remote_desktop.access_enabled' => true]);
        $owner = User::factory()->create();
        $viewer = User::factory()->create();
        $uninvited = User::factory()->create();
        $header = ['X-Proteus-Desktop-Key' => bin2hex(random_bytes(32))];
        Passport::actingAs($owner, ['app:read', 'app:write']);
        $device = $this->postJson(self::API.'/devices', [
            'installationId' => (string) Str::uuid(), 'name' => 'Shared desktop', 'platform' => 'linux',
        ], $header)->assertOk()->json('id');
        $base = self::API.'/devices/'.$device;
        $this->putJson($base.'/sharing', ['mode' => 'attended', 'expectedRevision' => 1], $header)->assertOk();
        foreach ([$viewer->email, 'missing@example.test'] as $address) {
            $this->postJson($base.'/invitations', ['email' => $address, 'permission' => 'manage'])
                ->assertAccepted()->assertExactJson(['received' => true]);
        }
        $this->assertDatabaseCount('remote_desktop_grants', 1);
        $grant = $this->getJson($base.'/grants')->assertOk()->assertJsonCount(1, 'items')->json('items.0.id');
        Passport::actingAs($uninvited, ['app:read', 'app:write']);
        $this->getJson(self::API)->assertExactJson(['owned' => [], 'shared' => [], 'invitations' => []]);
        $this->putJson(self::API.'/invitations/'.$grant, ['decision' => 'accept'])->assertNotFound();
        $this->deleteJson($base.'/grants/'.$grant)->assertNotFound();
        Passport::actingAs($viewer, ['app:read', 'app:write']);
        $this->getJson(self::API)->assertJsonCount(0, 'shared')->assertJsonPath('invitations.0.id', $grant);
        $this->putJson(self::API.'/invitations/'.$grant, ['decision' => 'accept'])->assertOk();
        $this->getJson(self::API)->assertJsonPath('shared.0.id', $device)->assertJsonPath('shared.0.access', 'request');
        Passport::actingAs($owner, ['app:read', 'app:write']);
        $this->putJson($base.'/sharing', ['mode' => 'managed', 'expectedRevision' => 2], $header)->assertOk();
        Passport::actingAs($viewer, ['app:read']);
        $this->getJson(self::API)->assertJsonPath('shared.0.access', 'manage');
        Passport::actingAs($owner, ['app:read', 'app:write']);
        $this->putJson($base.'/sharing', ['mode' => 'off', 'expectedRevision' => 3], $header)->assertOk();
        Passport::actingAs($viewer, ['app:read']);
        $this->getJson(self::API)->assertJsonCount(0, 'shared');
        Passport::actingAs($owner, ['app:read', 'app:write']);
        $this->deleteJson($base.'/grants/'.$grant)->assertOk();
        $this->putJson($base.'/sharing', ['mode' => 'managed', 'expectedRevision' => 4], $header)->assertOk();
        Passport::actingAs($viewer, ['app:read', 'app:write']);
        $this->getJson(self::API)->assertJsonCount(0, 'shared')->assertJsonCount(0, 'invitations');
        $this->putJson(self::API.'/invitations/'.$grant, ['decision' => 'accept'])->assertNotFound();
        $this->assertDatabaseHas('remote_desktop_grants', ['id' => $grant, 'status' => 'revoked']);
        DB::table('remote_desktop_grants')->where('id', $grant)->update(['status' => 'pending', 'expires_at' => now()->subSecond()]);
        $this->putJson(self::API.'/invitations/'.$grant, ['decision' => 'accept'])->assertNotFound();
    }

    public function test_a_second_client_using_the_owners_life_account_needs_an_explicit_grant(): void
    {
        config(['services.remote_desktop.access_enabled' => true]);
        $owner = User::factory()->create();
        $header = ['X-Proteus-Desktop-Key' => bin2hex(random_bytes(32))];
        Passport::actingAs($owner, ['app:read', 'app:write']);
        $device = $this->postJson(self::API.'/devices', [
            'installationId' => (string) Str::uuid(), 'name' => 'My desktop', 'platform' => 'darwin',
        ], $header)->assertOk()->json('id');
        $base = self::API.'/devices/'.$device;
        $this->putJson($base.'/sharing', ['mode' => 'managed', 'expectedRevision' => 1], $header)->assertOk();
        $this->getJson(self::API)->assertJsonCount(0, 'shared');
        $this->postJson($base.'/invitations', ['permission' => 'manage'])->assertUnprocessable();
        $this->postJson($base.'/invitations', ['self' => true, 'permission' => 'manage'])->assertAccepted();
        // Sharing with your own account needs no second acceptance, but remains an explicit, revocable grant.
        $this->getJson(self::API)->assertJsonCount(0, 'invitations')->assertJsonPath('shared.0.id', $device)->assertJsonPath('shared.0.access', 'manage');
        $grant = $this->getJson($base.'/grants')->json('items.0.id');
        $this->deleteJson($base.'/grants/'.$grant)->assertOk();
        $this->getJson(self::API)->assertJsonCount(0, 'shared');
        $this->postJson($base.'/invitations', ['email' => $owner->email, 'permission' => 'manage'])->assertAccepted();
        $this->getJson(self::API)->assertJsonPath('shared.0.id', $device);
    }

    public function test_sessions_require_an_accepted_grant_and_end_on_revocation_or_sharing_off(): void
    {
        config([
            'services.remote_desktop.access_enabled' => true,
            'services.remote_desktop.gateway_url' => 'http://127.0.0.1:14420',
            'services.remote_desktop.gateway_secret' => str_repeat('s', 64),
            'services.remote_desktop.public_origin' => 'https://meshcentral.example',
        ]);
        $ended = [];
        Http::fake(function (HttpRequest $request) use (&$ended) {
            $body = json_decode($request->body(), true);
            $expected = rtrim(strtr(base64_encode(hash_hmac('sha256', $request->header('X-Proteus-Timestamp')[0]."\n".parse_url($request->url(), PHP_URL_PATH)."\n".$request->body(), str_repeat('s', 64), true)), '+/', '-_'), '=');
            $this->assertSame($expected, $request->header('X-Proteus-Signature')[0]);

            return match (parse_url($request->url(), PHP_URL_PATH)) {
                '/admin/enroll' => Http::response(['agentTicket' => 'agent-ticket', 'nodes' => [['id' => 'node//n', 'online' => true]]]),
                '/admin/session' => Http::response(['publicId' => 'pub-'.count($ended), 'enterUrl' => 'https://meshcentral.example/proteus/enter', 'enterTicket' => 'enter.ticket', 'attended' => $body['attended']]),
                '/admin/end' => (function () use (&$ended, $body) {
                    $ended[] = $body['publicId'];

                    return Http::response(['ended' => true]);
                })(),
            };
        });
        $owner = User::factory()->create();
        $viewer = User::factory()->create();
        $stranger = User::factory()->create();
        $header = ['X-Proteus-Desktop-Key' => bin2hex(random_bytes(32))];
        Passport::actingAs($owner, ['app:read', 'app:write']);
        $device = $this->postJson(self::API.'/devices', ['installationId' => (string) Str::uuid(), 'name' => 'Studio Mac', 'platform' => 'darwin'], $header)->json('id');
        $base = self::API.'/devices/'.$device;
        $this->postJson($base.'/agent', ['architecture' => 'darwin-arm64'], $header)->assertConflict();
        $this->putJson($base.'/sharing', ['mode' => 'attended', 'expectedRevision' => 1], $header)->assertOk();
        $this->postJson($base.'/agent', ['architecture' => 'darwin-arm64'])->assertForbidden();
        $this->postJson($base.'/agent', ['architecture' => 'darwin-arm64'], $header)->assertOk()
            ->assertJsonPath('agentUrl', 'https://meshcentral.example/proteus/agent?arch=darwin-arm64&t=agent-ticket')
            ->assertJsonPath('online', true);
        $this->postJson($base.'/invitations', ['email' => $viewer->email, 'permission' => 'manage'])->assertAccepted();

        Passport::actingAs($stranger, ['app:read', 'app:write']);
        $this->postJson($base.'/sessions', ['client' => 'iPad'])->assertNotFound();
        Passport::actingAs($viewer, ['app:read', 'app:write']);
        $this->postJson($base.'/sessions', ['client' => 'iPad'])->assertNotFound();
        $grant = $this->getJson(self::API)->json('invitations.0.id');
        $this->putJson(self::API.'/invitations/'.$grant, ['decision' => 'accept'])->assertOk();
        $session = $this->postJson($base.'/sessions', ['client' => 'iPad'])->assertCreated()
            ->assertJsonPath('attended', true)->assertJsonPath('url', 'https://meshcentral.example/proteus/enter?t=enter.ticket')->json('id');
        $this->assertDatabaseHas('remote_desktop_sessions', ['id' => $session, 'viewer_id' => $viewer->id, 'ended_at' => null]);

        Passport::actingAs($owner, ['app:read', 'app:write']);
        $this->deleteJson($base.'/grants/'.$grant)->assertOk();
        $this->assertSame(['pub-0'], $ended, 'Revocation ends the live share');
        $this->assertDatabaseMissing('remote_desktop_sessions', ['id' => $session, 'ended_at' => null]);

        // A managed computer with a manage grant connects without a prompt; turning sharing off ends it.
        $this->putJson($base.'/sharing', ['mode' => 'managed', 'expectedRevision' => 2], $header)->assertOk();
        $this->postJson($base.'/invitations', ['email' => $owner->email, 'permission' => 'manage'])->assertAccepted();
        $own = $this->postJson($base.'/sessions', ['client' => 'iPhone'])->assertCreated()->assertJsonPath('attended', false)->json('id');
        $this->putJson($base.'/sharing', ['mode' => 'off', 'expectedRevision' => 3], $header)->assertOk();
        $this->assertCount(2, $ended);
        $this->assertDatabaseMissing('remote_desktop_sessions', ['id' => $own, 'ended_at' => null]);
        $this->postJson($base.'/sessions', ['client' => 'iPhone'])->assertConflict();
    }
}

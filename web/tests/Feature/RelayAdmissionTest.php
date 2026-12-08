<?php

namespace Tests\Feature;

use App\Models\Membership;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Laravel\Passport\ClientRepository;
use Tests\CreatesBrain;
use Tests\TestCase;

class RelayAdmissionTest extends TestCase
{
    use CreatesBrain, LazilyRefreshDatabase;

    private const RELAY = 'wss://relay.example.test';

    protected function setUp(): void
    {
        parent::setUp();
        $key = openssl_pkey_new(['private_key_bits' => 2048]);
        openssl_pkey_export($key, $private);
        config([
            'app.key' => 'base64:'.base64_encode(str_repeat('s', 32)),
            'app.url' => 'https://life.example.test',
            'passport.private_key' => $private,
            'passport.public_key' => openssl_pkey_get_details($key)['key'],
            'remote.relay_url' => self::RELAY,
            'remote.relay_signing_seed' => str_repeat('d', 64),
        ]);
        $this->withoutVite();
    }

    private function grant(string $role = 'client', string $relay = self::RELAY): string
    {
        return '?'.http_build_query(['role' => $role, 'host' => (string) Str::uuid(), 'channel' => (string) Str::uuid(), 'relay' => $relay]);
    }

    public function test_browser_grants_require_strong_login_and_the_current_allowlisted_account(): void
    {
        $path = '/remote/relay-grant'.$this->grant();
        $this->getJson($path)->assertUnauthorized();
        $user = $this->owner();
        config(['remote.relay_account_ids' => [(string) $user->id]]);
        $account = hash_hmac('sha256', 'proteus-browser:'.$user->id, config('app.key'));
        $this->actingAs($user)->withHeader('X-Proteus-Account', $account)->getJson($path)->assertRedirect('/security');
        $this->signedIn($user)->withHeader('X-Proteus-Account', str_repeat('0', 64))->getJson($path)->assertConflict();
        $this->withHeader('X-Proteus-Account', $account);
        $this->getJson('/remote/relay-grant'.$this->grant('host'))->assertUnprocessable();
        $this->getJson('/remote/relay-grant'.$this->grant('client', 'wss://another.example.test'))->assertForbidden();

        $result = $this->getJson($path)->assertOk()->assertHeader('Cache-Control', 'no-store, private');
        [$message, $signature] = explode('.', $result->json('ticket'));
        $decoded = json_decode(base64_decode(strtr($message, '-_', '+/')), true, flags: JSON_THROW_ON_ERROR);
        $decodedSignature = base64_decode(strtr($signature, '-_', '+/'));
        $publicKey = sodium_crypto_sign_publickey(sodium_crypto_sign_seed_keypair(hex2bin(config('remote.relay_signing_seed'))));
        $this->assertTrue(sodium_crypto_sign_verify_detached($decodedSignature, $message, $publicKey));
        parse_str(substr($path, strpos($path, '?') + 1), $input);
        $this->assertSame($input['host'], $decoded['host']);
        $this->assertSame($input['channel'], $decoded['channel']);
        $this->assertSame('client', $decoded['role']);
        $this->assertSame(self::RELAY, $decoded['aud']);
        $this->assertSame('https://life.example.test', $decoded['iss']);
        $this->assertSame(180, $decoded['exp'] - $decoded['iat']);
        $this->assertNotSame($account, $decoded['sub']);
        $this->assertSame(['ticket'], array_keys($result->json()));

        $user->forceFill(['email_verified_at' => null])->save();
        $this->getJson($path)->assertForbidden();
        $user->forceFill(['email_verified_at' => now()])->save();
        config(['remote.relay_signing_seed' => null]);
        $this->getJson($path)->assertServiceUnavailable();
        config(['remote.relay_account_ids' => []]);
        $this->getJson($path)->assertForbidden();
        config(['remote.relay_account_ids' => [(string) $user->id], 'remote.relay_signing_seed' => str_repeat('d', 64)]);
        Membership::where('user_id', $user->id)->delete();
        $this->getJson($path)->assertForbidden();
    }

    public function test_native_relay_only_credentials_use_the_existing_login_without_life_or_app_access(): void
    {
        $user = $this->owner();
        $path = '/api/v1/relay-grant'.$this->grant();
        $this->getJson($path)->assertUnauthorized();
        config(['remote.relay_account_ids' => [(string) $user->id]]);

        $desktop = $this->nativeLogin($user, true, 'relay:use');
        $this->withToken($desktop['access_token'])->getJson('/api/v1/relay-account')
            ->assertOk()->assertJsonPath('workspaceId', (string) $user->current_workspace_id);
        $this->withToken($desktop['access_token'])->getJson('/api/v1/relay-grant'.$this->grant('host'))->assertOk();
        $this->getJson('/api/v1/life')->assertForbidden();
        $this->getJson('/api/v1/app?view=bootstrap')->assertForbidden();
        $this->deleteJson('/api/v1/native-session')->assertOk();
        Auth::forgetGuards();
        $this->getJson($path)->assertUnauthorized();

        $mobile = $this->nativeLogin($user, false, 'brain:read');
        $this->withToken($mobile['access_token'])->getJson($path)->assertOk();
        $this->getJson('/api/v1/relay-grant'.$this->grant('host'))->assertForbidden();
        $user->forceFill(['email_verified_at' => null])->save();
        Auth::forgetGuards();
        $this->getJson('/api/v1/relay-account')->assertForbidden();
        $this->getJson($path)->assertForbidden();
        $user->forceFill(['email_verified_at' => now()])->save();
        Auth::forgetGuards();
        config(['remote.relay_account_ids' => []]);
        $this->getJson($path)->assertForbidden();
    }

    /** @return array{access_token: string, refresh_token: string} */
    private function nativeLogin(User $user, bool $desktop, string $scope): array
    {
        $redirect = $desktop ? 'proteus-desktop://life-oauth/callback' : 'proteus://life-oauth/callback';
        $client = app(ClientRepository::class)->createAuthorizationCodeGrantClient('Synthetic relay', [$redirect], false);
        config([$desktop ? 'native.desktop_client_id' : 'native.client_id' => $client->id]);
        $verifier = str_repeat('k', 64);
        $challenge = rtrim(strtr(base64_encode(hash('sha256', $verifier, true)), '+/', '-_'), '=');
        $params = ['client_id' => $client->id, 'redirect_uri' => $redirect, 'response_type' => 'code', 'scope' => $scope, 'state' => 'relay-state', 'code_challenge' => $challenge, 'code_challenge_method' => 'S256'];
        $consent = $this->signedIn($user)->get('/oauth/authorize?'.http_build_query($params))->assertOk();
        $approved = $this->post('/oauth/authorize', ['client_id' => $client->id, 'state' => 'relay-state', 'auth_token' => $consent->viewData('authToken')])->assertRedirect();
        parse_str(parse_url($approved->headers->get('Location'), PHP_URL_QUERY), $callback);
        $token = $this->postJson('/oauth/token', ['grant_type' => 'authorization_code', 'client_id' => $client->id, 'redirect_uri' => $redirect, 'code_verifier' => $verifier, 'code' => $callback['code']])->assertOk()->json();
        Auth::forgetGuards();

        return $token;
    }
}

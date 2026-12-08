<?php

namespace App\Services;

use App\Models\Membership;
use App\Models\User;
use Illuminate\Support\Str;

class RelayAdmission
{
    public function assertAllowed(User $user): void
    {
        abort_unless(
            $user->email_verified_at !== null
                && in_array((string) $user->getAuthIdentifier(), config('remote.relay_account_ids'), true)
                && Membership::where('user_id', $user->getAuthIdentifier())->where('workspace_id', $user->current_workspace_id)->exists(),
            403,
            'This website account is not authorized for the relay.',
        );
    }

    public function issue(User $user, string $relay, string $role, string $host, string $channel): string
    {
        $this->assertAllowed($user);
        $audience = config('remote.relay_url');
        $issuer = rtrim(config('app.url'), '/');
        $seed = config('remote.relay_signing_seed');
        abort_unless(
            function_exists('sodium_crypto_sign_seed_keypair') && is_string($seed) && preg_match('/\A[a-f0-9]{64}\z/', $seed)
                && is_string($audience) && preg_match('#\Awss://[a-z0-9.-]+(?::[0-9]+)?\z#', $audience)
                && preg_match('#\Ahttps://[a-z0-9.-]+(?::[0-9]+)?\z#', $issuer),
            503,
            'Relay account authorization is unavailable.',
        );
        abort_unless(hash_equals($audience, $relay), 403, 'This website does not authorize the selected relay.');
        $issuedAt = now()->timestamp;
        $payload = $this->base64url(json_encode([
            'v' => 1,
            'iss' => $issuer,
            'aud' => $audience,
            'sub' => hash_hmac('sha256', 'proteus-relay:'.$user->getAuthIdentifier(), config('app.key')),
            'role' => $role,
            'host' => strtolower($host),
            'channel' => strtolower($channel),
            'jti' => (string) Str::uuid(),
            'iat' => $issuedAt,
            'exp' => $issuedAt + 180,
        ], JSON_THROW_ON_ERROR));
        $secret = sodium_crypto_sign_secretkey(sodium_crypto_sign_seed_keypair(hex2bin($seed)));
        $signature = sodium_crypto_sign_detached($payload, $secret);
        sodium_memzero($secret);

        return $payload.'.'.$this->base64url($signature);
    }

    private function base64url(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }
}

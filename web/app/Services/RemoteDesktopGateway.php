<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;

/**
 * Signed client for the loopback Proteus MeshCentral gateway. The gateway alone
 * holds the MeshCentral service account; Life decides who may connect.
 */
class RemoteDesktopGateway
{
    /**
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public function call(string $operation, array $input): array
    {
        $url = config('services.remote_desktop.gateway_url');
        $secret = config('services.remote_desktop.gateway_secret');
        abort_unless(is_string($url) && $url !== '' && is_string($secret) && strlen($secret) >= 32, 503, 'Remote Desktop connections are not configured on this Life service.');
        $path = '/admin/'.$operation;
        $body = json_encode($input, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
        $timestamp = (string) time();
        $signature = rtrim(strtr(base64_encode(hash_hmac('sha256', $timestamp."\n".$path."\n".$body, $secret, true)), '+/', '-_'), '=');
        $response = Http::timeout(20)->withHeaders([
            'X-Proteus-Timestamp' => $timestamp,
            'X-Proteus-Signature' => $signature,
        ])->withBody($body, 'application/json')->post(rtrim($url, '/').$path);
        if ($response->failed()) {
            $status = in_array($response->status(), [404, 409, 422], true) ? $response->status() : 502;
            abort($status, (string) ($response->json('error') ?: 'The Remote Desktop service is unavailable.'));
        }

        return (array) $response->json();
    }

    public function publicOrigin(): string
    {
        return rtrim((string) config('services.remote_desktop.public_origin'), '/');
    }
}

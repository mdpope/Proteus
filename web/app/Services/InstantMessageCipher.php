<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use RuntimeException;
use Throwable;

/** Envelope encryption with an independently operated OpenBao Transit key. */
class InstantMessageCipher
{
    public function __construct(private string $endpoint, private string $mount, private string $keyName, private string $token)
    {
        if (! preg_match('#\Ahttps://[a-zA-Z0-9.-]+(?::[0-9]+)?\z#', $endpoint) || ! preg_match('/\A[a-zA-Z0-9_-]+\z/', $mount) || ! preg_match('/\A[a-zA-Z0-9_-]+\z/', $keyName) || $token === '') {
            throw new RuntimeException('Messaging key service is unavailable.');
        }
    }

    /** @return array{version:int,wrappedKey:string,nonce:string,tag:string,ciphertext:string} */
    public function encrypt(string $plaintext, string $context): array
    {
        $key = random_bytes(32);
        $nonce = random_bytes(12);
        try {
            $ciphertext = openssl_encrypt($plaintext, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $nonce, $tag, $context, 16);
            if ($ciphertext === false) {
                throw new RuntimeException('Messaging encryption failed.');
            }
            $wrapped = $this->transit('encrypt', ['plaintext' => base64_encode($key)]);
            if (! is_string($wrapped['ciphertext'] ?? null) || ! preg_match('/\Avault:v[1-9][0-9]*:[A-Za-z0-9+\/=]+\z/', $wrapped['ciphertext'])) {
                throw new RuntimeException('Messaging key service is unavailable.');
            }

            return ['version' => 1, 'wrappedKey' => $wrapped['ciphertext'], 'nonce' => base64_encode($nonce), 'tag' => base64_encode($tag), 'ciphertext' => base64_encode($ciphertext)];
        } finally {
            sodium_memzero($key);
        }
    }

    /** @param array{version:int,wrappedKey:string,nonce:string,tag:string,ciphertext:string} $envelope */
    public function decrypt(array $envelope, string $context): string
    {
        if (($envelope['version'] ?? null) !== 1 || ! is_string($envelope['wrappedKey'] ?? null) || ! preg_match('/\Avault:v[1-9][0-9]*:[A-Za-z0-9+\/=]+\z/', $envelope['wrappedKey'])) {
            throw new RuntimeException('Invalid messaging envelope.');
        }
        $nonce = base64_decode($envelope['nonce'] ?? '', true);
        $tag = base64_decode($envelope['tag'] ?? '', true);
        $ciphertext = base64_decode($envelope['ciphertext'] ?? '', true);
        if ($nonce === false || strlen($nonce) !== 12 || $tag === false || strlen($tag) !== 16 || $ciphertext === false) {
            throw new RuntimeException('Invalid messaging envelope.');
        }
        $result = $this->transit('decrypt', ['ciphertext' => $envelope['wrappedKey']]);
        $key = base64_decode($result['plaintext'] ?? '', true);
        if ($key === false || strlen($key) !== 32) {
            throw new RuntimeException('Messaging key service is unavailable.');
        }
        try {
            $plaintext = openssl_decrypt($ciphertext, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $nonce, $tag, $context);
            if ($plaintext === false) {
                throw new RuntimeException('Messaging authentication failed.');
            }

            return $plaintext;
        } finally {
            sodium_memzero($key);
        }
    }

    /** @param array<string,string> $payload @return array<string,mixed> */
    private function transit(string $operation, array $payload): array
    {
        try {
            $response = Http::withHeaders(['X-Vault-Token' => $this->token])->acceptJson()->withoutRedirecting()->timeout(5)->post("{$this->endpoint}/v1/{$this->mount}/{$operation}/{$this->keyName}", $payload);
            if (! $response->successful() || ! is_array($response->json('data'))) {
                throw new RuntimeException;
            }

            return $response->json('data');
        } catch (Throwable) {
            throw new RuntimeException('Messaging key service is unavailable.');
        }
    }
}

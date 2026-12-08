<?php

namespace App\Services;

use RuntimeException;

/** Runtime-only keyring supplied independently of the application deployment and backups. */
class InstantMessageKeyringCipher extends InstantMessageCipher
{
    /** @var array<string,string> */
    private array $keys;

    private string $active;

    public function __construct(string $path)
    {
        $resolved = realpath($path);
        $deployment = realpath(base_path());
        $stat = @lstat($path);
        if (! $resolved || ! $deployment || ! $stat || is_link($path) || ! is_file($path) || ($stat['mode'] & 0077) !== 0 || str_starts_with($resolved, $deployment.'/') || $resolved === $deployment) {
            throw new RuntimeException('Messaging keyring is unavailable.');
        }
        $data = json_decode((string) @file_get_contents($resolved), true);
        if (! is_array($data) || ! is_string($data['active'] ?? null) || ! is_array($data['keys'] ?? null) || ! preg_match('/\A[a-zA-Z0-9_-]{1,40}\z/', $data['active'])) {
            throw new RuntimeException('Messaging keyring is unavailable.');
        }
        $this->keys = [];
        foreach ($data['keys'] as $version => $encoded) {
            if (! is_string($version) || ! preg_match('/\A[a-zA-Z0-9_-]{1,40}\z/', $version) || ! is_string($encoded) || ($key = base64_decode($encoded, true)) === false || strlen($key) !== 32) {
                throw new RuntimeException('Messaging keyring is unavailable.');
            }
            $this->keys[$version] = $key;
        }
        $this->active = $data['active'];
        if (! isset($this->keys[$this->active])) {
            throw new RuntimeException('Messaging keyring is unavailable.');
        }
    }

    /** @return array{version:int,keyVersion:string,wrappedKey:string,wrapNonce:string,nonce:string,tag:string,ciphertext:string} */
    public function encrypt(string $plaintext, string $context): array
    {
        $dataKey = random_bytes(32);
        $nonce = random_bytes(12);
        $wrapNonce = random_bytes(SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES);
        try {
            $ciphertext = openssl_encrypt($plaintext, 'aes-256-gcm', $dataKey, OPENSSL_RAW_DATA, $nonce, $tag, $context, 16);
            if ($ciphertext === false) {
                throw new RuntimeException('Messaging encryption failed.');
            }
            $wrapped = sodium_crypto_aead_xchacha20poly1305_ietf_encrypt($dataKey, 'proteus-im-key:'.$this->active, $wrapNonce, $this->keys[$this->active]);

            return ['version' => 2, 'keyVersion' => $this->active, 'wrappedKey' => base64_encode($wrapped), 'wrapNonce' => base64_encode($wrapNonce), 'nonce' => base64_encode($nonce), 'tag' => base64_encode($tag), 'ciphertext' => base64_encode($ciphertext)];
        } finally {
            sodium_memzero($dataKey);
        }
    }

    /** @param array<string,mixed> $envelope */
    public function decrypt(array $envelope, string $context): string
    {
        $version = $envelope['keyVersion'] ?? null;
        if (($envelope['version'] ?? null) !== 2 || ! is_string($version) || ! isset($this->keys[$version])) {
            throw new RuntimeException('Messaging key version is unavailable.');
        }
        foreach (['wrappedKey', 'wrapNonce', 'nonce', 'tag', 'ciphertext'] as $field) {
            if (! is_string($envelope[$field] ?? null) || ($decoded[$field] = base64_decode($envelope[$field], true)) === false) {
                throw new RuntimeException('Invalid messaging envelope.');
            }
        }
        if (strlen($decoded['wrapNonce']) !== SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES || strlen($decoded['nonce']) !== 12 || strlen($decoded['tag']) !== 16) {
            throw new RuntimeException('Invalid messaging envelope.');
        }
        $dataKey = sodium_crypto_aead_xchacha20poly1305_ietf_decrypt($decoded['wrappedKey'], 'proteus-im-key:'.$version, $decoded['wrapNonce'], $this->keys[$version]);
        if ($dataKey === false || strlen($dataKey) !== 32) {
            throw new RuntimeException('Messaging authentication failed.');
        }
        try {
            $plaintext = openssl_decrypt($decoded['ciphertext'], 'aes-256-gcm', $dataKey, OPENSSL_RAW_DATA, $decoded['nonce'], $decoded['tag'], $context);
            if ($plaintext === false) {
                throw new RuntimeException('Messaging authentication failed.');
            }

            return $plaintext;
        } finally {
            sodium_memzero($dataKey);
        }
    }
}

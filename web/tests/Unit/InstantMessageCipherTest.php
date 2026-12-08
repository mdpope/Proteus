<?php

namespace Tests\Unit;

use App\Services\InstantMessageCipher;
use App\Services\InstantMessageKeyringCipher;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Tests\TestCase;

class InstantMessageCipherTest extends TestCase
{
    public function test_envelope_round_trips_and_binds_record_context(): void
    {
        $keys = [];
        Http::fake(function ($request) use (&$keys) {
            if (str_contains($request->url(), '/encrypt/')) {
                $wrapped = 'vault:v1:'.base64_encode(random_bytes(32));
                $keys[$wrapped] = $request['plaintext'];

                return Http::response(['data' => ['ciphertext' => $wrapped]]);
            }

            return Http::response(['data' => ['plaintext' => $keys[$request['ciphertext']]]]);
        });
        $cipher = new InstantMessageCipher('https://vault.example', 'transit', 'messages', 'fixture-token');
        $envelope = $cipher->encrypt('private content', 'conversation:message');
        $this->assertStringNotContainsString('private content', json_encode($envelope));
        $this->assertSame('private content', $cipher->decrypt($envelope, 'conversation:message'));
        $this->expectException(RuntimeException::class);
        $cipher->decrypt($envelope, 'other:message');
    }

    public function test_key_service_failure_never_falls_back_to_plaintext(): void
    {
        Http::fake(['*' => Http::response([], 503)]);
        $cipher = new InstantMessageCipher('https://vault.example', 'transit', 'messages', 'fixture-token');
        $this->expectException(RuntimeException::class);
        $cipher->encrypt('private content', 'record');
    }

    public function test_plain_http_key_service_is_rejected(): void
    {
        $this->expectException(RuntimeException::class);
        new InstantMessageCipher('http://vault.example', 'transit', 'messages', 'fixture-token');
    }

    public function test_keyring_rotation_preserves_old_versions_and_fails_closed_when_missing(): void
    {
        $path = tempnam(dirname(base_path()), 'im-test-');
        chmod($path, 0600);
        $old = base64_encode(random_bytes(32));
        $new = base64_encode(random_bytes(32));
        try {
            file_put_contents($path, json_encode(['active' => 'old', 'keys' => ['old' => $old]]));
            $envelope = (new InstantMessageKeyringCipher($path))->encrypt('secret', 'record');
            file_put_contents($path, json_encode(['active' => 'new', 'keys' => ['old' => $old, 'new' => $new]]));
            $rotated = new InstantMessageKeyringCipher($path);
            $this->assertSame('secret', $rotated->decrypt($envelope, 'record'));
            $this->assertSame('new', $rotated->encrypt('new secret', 'record')['keyVersion']);
            file_put_contents($path, json_encode(['active' => 'new', 'keys' => ['new' => $new]]));
            $this->expectException(RuntimeException::class);
            (new InstantMessageKeyringCipher($path))->decrypt($envelope, 'record');
        } finally {
            unlink($path);
        }
    }
}

<?php

namespace Tests\Feature;

use App\Services\InstantMessageAttachments;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Passport\Passport;
use Tests\CreatesBrain;
use Tests\TestCase;

class InstantMessageAttachmentTest extends TestCase
{
    use CreatesBrain, LazilyRefreshDatabase;

    public function test_expiry_is_bound_to_acceptance_and_removes_ciphertext_while_preserving_history(): void
    {
        $file = tempnam(dirname(base_path()), 'test-file-key-');
        try {
            chmod($file, 0600);
            file_put_contents($file, json_encode(['active' => 'v1', 'keys' => ['v1' => base64_encode(random_bytes(32))]]));
            config(['services.instant_messages' => ['enabled' => true, 'provider' => 'keyring', 'keyring_path' => $file]]);
            $start = Carbon::parse('2026-03-08 07:00:00', 'UTC');
            $this->travelTo($start);
            $alice = $this->owner();
            $outsider = $this->owner();
            Passport::actingAs($alice, ['app:read', 'app:write']);
            $this->putJson('/api/v1/app/im/settings', ['enabled' => true])->assertOk();
            $conversation = $this->postJson('/api/v1/app/im/conversations', ['type' => 'self'])->json('id');
            $id = (string) Str::uuid();
            $base = "/api/v1/app/im/conversations/$conversation";
            $path = "$base/attachments/$id";
            $bytes = random_bytes(81);
            $fileInfo = ['size' => 81, 'parts' => 1, 'kind' => 'file', 'name' => 'Private sample.png', 'mime' => 'image/png'];
            $this->putJson($path, $fileInfo)->assertOk()->assertJsonPath('expiresAt', null);
            $send = ['id' => (string) Str::uuid(), 'body' => '', 'attachmentIds' => [$id]];
            $this->postJson("$base/messages", $send)->assertConflict();
            $this->assertDatabaseCount('im_messages', 0);
            $this->putJson("$path/parts/0", ['base64' => base64_encode($bytes)])->assertOk();
            $this->putJson("$path/parts/0", ['base64' => base64_encode($bytes)])->assertOk();
            $this->putJson("$path/parts/0", ['base64' => base64_encode(random_bytes(81))])->assertConflict();
            $this->assertStringNotContainsString('Private sample.png', DB::table('im_attachments')->value('metadata'));
            $this->assertStringNotContainsString(base64_encode($bytes), DB::table('im_relay_attachment_parts')->value('envelope'));
            $accepted = $start->copy()->addHours(2);
            $this->travelTo($accepted);
            $expiry = $accepted->copy()->addHours(720);
            $this->postJson("$base/messages", $send)->assertCreated()->assertJsonPath('attachments.0.expiresAt', $expiry->toIso8601String());
            $this->postJson("$base/messages", $send)->assertCreated()->assertJsonPath('attachments.0.expiresAt', $expiry->toIso8601String());
            $this->putJson("$path/scratch", ['name' => 'replace', 'content' => 'replacement', 'expectedRevision' => 1])->assertForbidden();
            Passport::actingAs($outsider, ['app:read', 'app:write']);
            $this->putJson('/api/v1/app/im/settings', ['enabled' => true])->assertOk();
            $this->getJson("$path/parts/0")->assertNotFound();
            Passport::actingAs($alice, ['app:read', 'app:write']);
            $this->travelTo($expiry->copy()->subSecond());
            $this->getJson("$path/parts/0")->assertOk()->assertJsonPath('base64', base64_encode($bytes));
            $this->travelTo($expiry);
            $this->getJson("$path/parts/0")->assertGone();
            InstantMessageAttachments::prune();
            InstantMessageAttachments::prune();
            $this->assertDatabaseCount('im_relay_attachment_parts', 0);
            $this->getJson("$base/messages")->assertJsonPath('items.0.attachments.0.expired', true)
                ->assertJsonPath('items.0.attachments.0.name', 'Private sample.png');
        } finally {
            $this->travelBack();
            unlink($file);
        }
    }
}

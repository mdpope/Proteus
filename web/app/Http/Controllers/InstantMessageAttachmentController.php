<?php

namespace App\Http\Controllers;

use App\Services\InstantMessageAccess;
use App\Services\InstantMessageAttachments as Attachments;
use App\Services\InstantMessageDelivery;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class InstantMessageAttachmentController extends Controller
{
    public function __construct(private InstantMessageAccess $access) {}

    private function user(Request $request, string $conversation): int
    {
        $user = $this->access->account($request);
        $this->access->enabled($user);
        $this->access->member($conversation, $user);

        return $user;
    }

    private function reply(array $data): JsonResponse
    {
        return response()->json($data)->header('Cache-Control', 'private, no-store');
    }

    private function encrypted(string $bytes, string $context): string
    {
        return json_encode($this->access->cipher()->encrypt($bytes, $context), JSON_THROW_ON_ERROR);
    }

    private function row(string $conversation, string $attachment, bool $lock = false): object
    {
        $query = DB::table('im_attachments')->where(['id' => $attachment, 'conversation_id' => $conversation]);
        if ($lock) {
            $query->lockForUpdate();
        }

        return $query->first() ?? abort(404);
    }

    public function stage(Request $request, string $conversation, string $attachment): JsonResponse
    {
        $user = $this->user($request, $conversation);
        $input = $request->validate(['name' => 'required|string|max:255', 'mime' => 'required|string|max:100',
            'size' => 'required|integer|min:0|max:19660800', 'parts' => 'required|integer|min:1|max:100', 'kind' => 'required|in:file,scratch']);
        abort_if(preg_match('/[\x00-\x1f\x7f\/\\\\]/', $input['name']) || ! preg_match('#^[a-z0-9.+-]+/[a-z0-9.+-]+$#iD', $input['mime']), 422);
        abort_unless((int) $input['parts'] === max(1, (int) ceil($input['size'] / Attachments::PART_BYTES)), 422);
        abort_if($input['kind'] === 'scratch' && (! in_array($input['mime'], ['text/markdown', 'text/html'], true) || $input['size'] > Attachments::PART_BYTES), 422);
        $row = DB::transaction(function () use ($user, $conversation, $attachment, $input) {
            DB::table('users')->where('id', $user)->lockForUpdate()->first();
            $existing = DB::table('im_attachments')->where('id', $attachment)->first();
            if ($existing) {
                abort_unless($existing->conversation_id === $conversation && (int) $existing->author_id === $user, 404);
                $metadata = Attachments::describe($existing);
                foreach (['kind', 'name', 'mime', 'size', 'parts'] as $key) {
                    abort_unless((string) $metadata[$key] === (string) $input[$key], 409);
                }

                return $metadata;
            }
            $staged = DB::table('im_attachments')->where('author_id', $user)->whereNull('message_id');
            abort_if($staged->count() >= 40 || $staged->sum('size') + $input['size'] > 100 * 1024 * 1024, 429, 'Too many pending uploads.');
            DB::table('im_attachments')->insert(['id' => $attachment, 'author_id' => $user, 'conversation_id' => $conversation,
                'size' => $input['size'], 'parts' => $input['parts'], 'kind' => $input['kind'], 'created_at' => now(),
                'metadata' => $this->encrypted(json_encode(['name' => $input['name'], 'mime' => $input['mime']], JSON_THROW_ON_ERROR), 'im:metadata:'.$attachment)]);

            return Attachments::describe($this->row($conversation, $attachment));
        });

        return $this->reply($row);
    }

    public function writePart(Request $request, string $conversation, string $attachment, int $index): JsonResponse
    {
        $user = $this->user($request, $conversation);
        $encoded = $request->validate(['base64' => 'present|nullable|string|max:262144'])['base64'] ?? '';
        $bytes = base64_decode($encoded, true);
        abort_if($bytes === false, 422);
        DB::transaction(function () use ($conversation, $attachment, $user, $index, $bytes) {
            $row = $this->row($conversation, $attachment, true);
            abort_unless((int) $row->author_id === $user, 404);
            abort_unless($index >= 0 && $index < (int) $row->parts, 422);
            $expected = min(Attachments::PART_BYTES, (int) $row->size - Attachments::PART_BYTES * $index);
            abort_unless(strlen($bytes) === $expected, 422, 'Upload part has an unexpected size.');
            abort_if($row->message_id !== null, 409, 'Attachment was already sent.');
            $part = ['attachment_id' => $attachment, 'part_index' => $index];
            $existing = DB::table('im_relay_attachment_parts')->where($part)->value('envelope');
            $context = "im:part:$attachment:$index";
            if ($existing !== null) {
                abort_unless(hash_equals($this->access->cipher()->decrypt(json_decode($existing, true, flags: JSON_THROW_ON_ERROR), $context), $bytes), 409);

                return;
            }
            DB::table('im_relay_attachment_parts')->insert($part + ['envelope' => $this->encrypted($bytes, $context)]);
        });

        return $this->reply(['id' => $attachment, 'index' => $index]);
    }

    public function readPart(Request $request, string $conversation, string $attachment, int $index): JsonResponse
    {
        $user = $this->user($request, $conversation);
        $row = $this->row($conversation, $attachment);
        if ($row->message_id === null) {
            abort_unless((int) $row->author_id === $user, 404);
        } else {
            $this->access->visibleMessage($conversation, $row->message_id, $user);
        }
        abort_if($row->expires_at && CarbonImmutable::parse($row->expires_at, 'UTC')->lessThanOrEqualTo(now()), 410, 'Attachment expired.');
        $envelope = DB::table('im_relay_attachment_parts')->where(['attachment_id' => $attachment, 'part_index' => $index])->value('envelope');
        abort_unless($envelope, 404);
        $bytes = $this->access->cipher()->decrypt(json_decode($envelope, true, flags: JSON_THROW_ON_ERROR), "im:part:$attachment:$index");

        return $this->reply(['base64' => base64_encode($bytes), 'revision' => (int) $row->revision]);
    }

    public function editScratch(Request $request, string $conversation, string $attachment): JsonResponse
    {
        $user = $this->user($request, $conversation);
        $input = $request->validate(['name' => 'required|string|max:255', 'content' => 'present|nullable|string', 'expectedRevision' => 'required|integer|min:1']);
        $content = $input['content'] ?? '';
        abort_if(strlen($content) > Attachments::PART_BYTES, 422);
        $edited = DB::transaction(function () use ($conversation, $attachment, $user, $input, $content) {
            $row = $this->row($conversation, $attachment, true);
            abort_unless($row->kind === 'scratch' && (int) $row->author_id === $user, 403);
            if ($row->message_id) {
                $this->access->visibleMessage($conversation, $row->message_id, $user);
            }
            abort_unless((int) $row->revision === (int) $input['expectedRevision'], 409, 'The Scratch was edited elsewhere.');
            $mime = Attachments::describe($row)['mime'];
            DB::table('im_relay_attachment_parts')->updateOrInsert(['attachment_id' => $attachment, 'part_index' => 0], ['envelope' => $this->encrypted($content, "im:part:$attachment:0")]);
            DB::table('im_attachments')->where('id', $attachment)->update(['metadata' => $this->encrypted(json_encode(['name' => $input['name'], 'mime' => $mime], JSON_THROW_ON_ERROR), 'im:metadata:'.$attachment),
                'size' => strlen($content), 'revision' => $row->revision + 1]);
            if ($row->message_id) {
                InstantMessageDelivery::updated($conversation, $row->message_id, $user);
            }

            return Attachments::describe($this->row($conversation, $attachment));
        });

        return $this->reply($edited);
    }
}

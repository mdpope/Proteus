<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use DateTimeInterface;
use Illuminate\Support\Facades\DB;

class InstantMessageAttachments
{
    public const PART_BYTES = 196608;

    public static function bind(string $conversation, int $user, string $messageId, array $ids, DateTimeInterface|string $acceptedAt): void
    {
        if ($ids === []) {
            return;
        }
        abort_unless(count($ids) <= 10 && count(array_unique($ids)) === count($ids), 422);
        $rows = DB::table('im_attachments')->where('conversation_id', $conversation)->where('author_id', $user)
            ->whereIn('id', $ids)->whereNull('message_id')->orderBy('id')->lockForUpdate()->get()->keyBy('id');
        abort_unless($rows->count() === count($ids), 409, 'Select the files again before sending.');
        $counts = DB::table('im_relay_attachment_parts')->whereIn('attachment_id', $ids)
            ->groupBy('attachment_id')->selectRaw('attachment_id, count(*) as total')->pluck('total', 'attachment_id');
        $expiry = CarbonImmutable::parse($acceptedAt)->utc()->addHours(720);
        foreach ($ids as $position => $id) {
            $row = $rows[$id];
            abort_unless((int) ($counts[$id] ?? 0) === (int) $row->parts, 409, 'An attachment is still uploading.');
            DB::table('im_attachments')->where('id', $id)->update([
                'message_id' => $messageId, 'position' => $position, 'expires_at' => $row->kind === 'file' ? $expiry : null,
            ]);
        }
    }

    public static function forMessage(string $messageId): array
    {
        return DB::table('im_attachments')->where('message_id', $messageId)->orderBy('position')->get()
            ->map(fn ($row) => self::describe($row))->all();
    }

    public static function describe(object $row): array
    {
        $metadata = json_decode(app(InstantMessageAccess::class)->cipher()->decrypt(json_decode($row->metadata, true, flags: JSON_THROW_ON_ERROR), 'im:metadata:'.$row->id), true, flags: JSON_THROW_ON_ERROR);
        $expires = $row->expires_at ? CarbonImmutable::parse($row->expires_at, 'UTC') : null;

        return [
            'id' => $row->id, 'kind' => $row->kind, 'name' => $metadata['name'], 'mime' => $metadata['mime'],
            'authorId' => hash_hmac('sha256', 'proteus-life:'.$row->author_id, config('app.key')),
            'size' => (int) $row->size, 'parts' => (int) $row->parts, 'revision' => (int) $row->revision,
            'expiresAt' => $expires?->toIso8601String(), 'expired' => $expires?->lessThanOrEqualTo(now()) ?? false,
        ];
    }

    public static function prune(): void
    {
        DB::table('im_attachments')->whereNull('purged_at')->where('expires_at', '<=', now('UTC'))
            ->chunkById(100, function ($rows) {
                $ids = $rows->pluck('id');
                DB::transaction(function () use ($ids) {
                    DB::table('im_relay_attachment_parts')->whereIn('attachment_id', $ids)->delete();
                    DB::table('im_attachments')->whereIn('id', $ids)->update(['purged_at' => now()]);
                });
            });
        DB::table('im_attachments')->whereNull('message_id')->where('created_at', '<=', now()->subDay())->delete();
    }
}

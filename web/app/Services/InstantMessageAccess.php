<?php

namespace App\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Throwable;

class InstantMessageAccess
{
    public function account(Request $request): int
    {
        $user = $request->user();
        if (! $request->is('api/*')) {
            abort_unless(hash_equals(hash_hmac('sha256', 'proteus-browser:'.$user->id, config('app.key')), (string) $request->header('X-Proteus-Account')), 409);
        }
        if ($request->has('expectedAccountId')) {
            abort_unless(hash_equals($this->accountId($user->id), (string) $request->input('expectedAccountId')), 409);
        }

        return $user->id;
    }

    public function accountId(int $user): string
    {
        return hash_hmac('sha256', 'proteus-life:'.$user, config('app.key'));
    }

    public function available(): bool
    {
        $config = config('services.instant_messages');
        if (empty($config['enabled'])) {
            return false;
        }
        if (($config['provider'] ?? 'transit') === 'keyring') {
            try {
                new InstantMessageKeyringCipher($config['keyring_path'] ?? '');

                return true;
            } catch (Throwable) {
                return false;
            }
        }

        return ($config['provider'] ?? 'transit') === 'transit' && ! empty($config['endpoint']) && ! empty($config['key']) && ! empty($config['token']);
    }

    public function cipher(): InstantMessageCipher
    {
        abort_unless($this->available(), 503, 'Instant Messages key service is unavailable.');
        $config = config('services.instant_messages');
        try {
            return ($config['provider'] ?? 'transit') === 'keyring'
                ? new InstantMessageKeyringCipher($config['keyring_path'])
                : new InstantMessageCipher($config['endpoint'], $config['mount'], $config['key'], $config['token']);
        } catch (Throwable) {
            abort(503, 'Instant Messages key service is unavailable.');
        }
    }

    public function enabled(int $user): void
    {
        abort_unless(DB::table('im_settings')->where('user_id', $user)->where('enabled', true)->exists(), 403, 'Enable Instant Messages first.');
        abort_unless($this->available(), 503, 'Instant Messages key service is unavailable.');
    }

    public function blockedDirectIds(int $user): array
    {
        $identities = DB::table('im_friendships')->where('status', 'blocked')->where(fn ($q) => $q->where('first_user_id', $user)->orWhere('second_user_id', $user))->get()->map(fn ($row) => 'direct:'.$row->first_user_id.':'.$row->second_user_id)->all();

        return DB::table('im_conversations')->whereIn('identity', $identities)->pluck('id')->all();
    }

    public function member(string $conversation, int $user): object
    {
        $member = DB::table('im_members')->where('conversation_id', $conversation)->where('user_id', $user)->where('status', 'active')->first();
        abort_unless($member, 404);
        abort_if(in_array($conversation, $this->blockedDirectIds($user), true), 404);

        return $member;
    }

    public function visibleMessage(string $conversation, string $message, int $user): object
    {
        $member = $this->member($conversation, $user);
        $row = DB::table('im_messages')->where('conversation_id', $conversation)->where('id', $message)->where('sequence', '>', $member->after_sequence)->first();
        abort_unless($row, 404);
        if ($row->parent_id) {
            abort_unless(DB::table('im_messages')->where('conversation_id', $conversation)->where('id', $row->parent_id)->where('sequence', '>', $member->after_sequence)->whereNull('parent_id')->exists(), 404);
        }

        return $row;
    }

    public function canNotify(int $user, array $notification): bool
    {
        if (($notification['type'] ?? null) === 'im.group-invitation') {
            $destination = $notification['destination'] ?? [];
            if (($destination['kind'] ?? null) !== 'im-group-invitation' || ($destination['accountId'] ?? null) !== $this->accountId($user) || ! is_string($destination['conversationId'] ?? null) || ! is_string($destination['inviteId'] ?? null)) {
                return false;
            }

            return DB::table('im_members')->where('conversation_id', $destination['conversationId'])->where('user_id', $user)->where('status', 'pending')->where('invite_id', $destination['inviteId'])->exists();
        }
        if (($notification['type'] ?? null) === 'im.invitation') {
            $destination = $notification['destination'] ?? [];
            if (($destination['kind'] ?? null) !== 'im-invitation' || ($destination['accountId'] ?? null) !== $this->accountId($user) || ! is_string($destination['friendshipId'] ?? null) || ! ctype_digit($destination['friendshipId'])) {
                return false;
            }

            return DB::table('im_friendships')->where('id', $destination['friendshipId'])->where('status', 'pending')->where('inviter_id', '!=', $user)->where(fn ($q) => $q->where('first_user_id', $user)->orWhere('second_user_id', $user))->exists();
        }
        if (($notification['type'] ?? null) !== 'im.message') {
            return true;
        }
        $destination = $notification['destination'] ?? [];
        if (($destination['kind'] ?? null) !== 'instant-message' || ($destination['accountId'] ?? null) !== $this->accountId($user) || ! is_string($destination['conversationId'] ?? null) || ! is_string($destination['messageId'] ?? null)) {
            return false;
        }
        try {
            $this->enabled($user);
            $message = $this->visibleMessage($destination['conversationId'], $destination['messageId'], $user);
            $read = (int) DB::table('im_read_states')->where('user_id', $user)->where('conversation_id', $destination['conversationId'])->value('sequence');

            return $message->sequence > $read;
        } catch (Throwable) {
            return false;
        }
    }
}

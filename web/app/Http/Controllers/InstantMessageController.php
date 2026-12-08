<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\InstantMessageAccess;
use App\Services\InstantMessageAttachments;
use App\Services\InstantMessageCipher;
use App\Services\InstantMessageDelivery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\HttpKernel\Exception\HttpException;

class InstantMessageController extends Controller
{
    private function account(Request $request): int
    {
        return app(InstantMessageAccess::class)->account($request);
    }

    private function accountId(int $id): string
    {
        return app(InstantMessageAccess::class)->accountId($id);
    }

    private function available(): bool
    {
        return app(InstantMessageAccess::class)->available();
    }

    private function cipher(): InstantMessageCipher
    {
        return app(InstantMessageAccess::class)->cipher();
    }

    private function encrypt(string $value, string $context): string
    {
        try {
            return json_encode($this->cipher()->encrypt($value, $context), JSON_THROW_ON_ERROR);
        } catch (RuntimeException) {
            abort(503, 'Instant Messages key service is unavailable.');
        }
    }

    private function decrypt(string $value, string $context): string
    {
        try {
            return $this->cipher()->decrypt(json_decode($value, true, flags: JSON_THROW_ON_ERROR), $context);
        } catch (\Throwable) {
            abort(503, 'Instant Messages content is unavailable.');
        }
    }

    private function enabled(int $user): void
    {
        app(InstantMessageAccess::class)->enabled($user);
    }

    private function response(array $data, int $status = 200): JsonResponse
    {
        return response()->json($data, $status)->header('Cache-Control', 'private, no-store');
    }

    public function settings(Request $request): JsonResponse
    {
        $user = $this->account($request);

        $settings = DB::table('im_settings')->where('user_id', $user)->first();

        return $this->response(['enabled' => (bool) ($settings->enabled ?? false), 'available' => $this->available(), 'availability' => $settings->availability ?? 'automatic', 'giphyKey' => config('services.instant_messages.giphy_public_key') ?: null]);
    }

    public function relayTicket(Request $request): JsonResponse
    {
        $user = $this->account($request);
        $this->enabled($user);
        $url = config('services.instant_messages.relay_url');
        $secret = config('services.instant_messages.relay_secret');
        abort_unless(is_string($url) && preg_match('#\Awss://[a-zA-Z0-9.-]+(?::[0-9]+)?\z#', $url) && is_string($secret) && preg_match('/\A[a-f0-9]{64}\z/', $secret), 503, 'Instant Messages relay is unavailable.');
        $expires = now()->addMinutes(2);
        $payload = rtrim(strtr(base64_encode(json_encode(['sub' => $this->accountId($user), 'exp' => $expires->timestamp, 'aud' => 'proteus-im'], JSON_THROW_ON_ERROR)), '+/', '-_'), '=');
        $signature = rtrim(strtr(base64_encode(hash_hmac('sha256', $payload, hex2bin($secret), true)), '+/', '-_'), '=');

        return $this->response(['url' => $url.'/im/socket', 'ticket' => $payload.'.'.$signature, 'expiresAt' => $expires->toISOString()]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $user = $this->account($request);
        $input = $request->validate(['enabled' => 'sometimes|boolean', 'availability' => 'sometimes|in:automatic,available,away,offline']);
        abort_if($input === [], 422);
        if ($input['enabled'] ?? false) {
            $this->cipher();
        }
        DB::transaction(function () use ($user, $input) {
            User::whereKey($user)->lockForUpdate()->firstOrFail();
            DB::table('im_settings')->updateOrInsert(['user_id' => $user], $input);
            if (array_key_exists('enabled', $input) && ! $input['enabled']) {
                DB::table('im_presence')->where('user_id', $user)->delete();
            }
        });

        return $this->settings($request);
    }

    public function updatePresence(Request $request): JsonResponse
    {
        $user = $this->account($request);
        $input = $request->validate(['deviceId' => 'required|uuid', 'active' => 'required|boolean']);
        $expires = now()->addSeconds(90);
        DB::transaction(function () use ($user, $input, $expires) {
            User::whereKey($user)->lockForUpdate()->firstOrFail();
            $this->enabled($user);
            DB::table('im_presence')->updateOrInsert(['user_id' => $user, 'device_id' => $input['deviceId']], ['active' => $input['active'], 'expires_at' => $expires]);
        });

        return $this->response(['expiresAt' => $expires->toISOString()]);
    }

    private function friendPresence(int $user): string
    {
        $settings = DB::table('im_settings')->where('user_id', $user)->first();
        if (! $settings || ! $settings->enabled || $settings->availability === 'offline') {
            return 'offline';
        }
        $connections = DB::table('im_presence')->where('user_id', $user)->where('expires_at', '>', now());
        if (! (clone $connections)->exists()) {
            return 'offline';
        }
        if ($settings->availability === 'away') {
            return 'away';
        }
        if ($settings->availability === 'available') {
            return 'available';
        }

        return (clone $connections)->where('active', true)->exists() ? 'available' : 'away';
    }

    public function friends(Request $request): JsonResponse
    {
        $user = $this->account($request);
        $this->enabled($user);
        $rows = DB::table('im_friendships')->where(fn ($q) => $q->where('first_user_id', $user)->orWhere('second_user_id', $user))->get();
        $items = [];
        foreach ($rows as $row) {
            // Outgoing pending invitations must not reveal whether an address exists.
            if ($row->status === 'pending' && (int) $row->inviter_id === $user) {
                continue;
            }
            if ($row->status === 'blocked' && (int) $row->blocked_by !== $user) {
                continue;
            }
            $other = User::find((int) $row->first_user_id === $user ? $row->second_user_id : $row->first_user_id);
            if ($other) {
                $item = ['id' => (string) $row->id, 'status' => $row->status, 'direction' => (int) $row->inviter_id === $user ? 'outgoing' : 'incoming', 'accountId' => $this->accountId($other->id), 'displayName' => $other->name];
                if ($row->status === 'accepted') {
                    $item['presence'] = $this->friendPresence($other->id);
                }
                $items[] = $item;
            }
        }

        return $this->response(['items' => $items]);
    }

    public function inviteFriend(Request $request): JsonResponse
    {
        $user = $this->account($request);
        $this->enabled($user);
        $input = $request->validate(['email' => 'required|email|max:255']);
        $other = User::where('email', $input['email'])->whereNotNull('email_verified_at')->first();
        if ($other && $other->id !== $user) {
            DB::transaction(function () use ($user, $other) {
                User::whereKey(min($user, $other->id))->lockForUpdate()->firstOrFail();
                $pair = ['first_user_id' => min($user, $other->id), 'second_user_id' => max($user, $other->id)];
                $existing = DB::table('im_friendships')->where($pair)->first();
                if (! $existing) {
                    $id = DB::table('im_friendships')->insertGetId($pair + ['inviter_id' => $user, 'status' => 'pending']);
                    app(InstantMessageDelivery::class)->queueFriendInvitation($other->id, User::findOrFail($user), $id);
                } elseif ($existing->status === 'pending' && (int) $existing->inviter_id !== $user) {
                    DB::table('im_friendships')->where('id', $existing->id)->update(['status' => 'accepted']);
                }
            });
        }

        return $this->response(['acknowledged' => true]);
    }

    public function acceptFriend(Request $request, int $friendship): JsonResponse
    {
        $user = $this->account($request);
        $input = $request->validate(['enable' => 'sometimes|boolean']);
        if ($input['enable'] ?? false) {
            $this->cipher();
        } else {
            $this->enabled($user);
        }
        DB::transaction(function () use ($user, $friendship, $input) {
            User::whereKey($user)->lockForUpdate()->firstOrFail();
            $changed = DB::table('im_friendships')->where('id', $friendship)->where('status', 'pending')->where('inviter_id', '!=', $user)->where(fn ($q) => $q->where('first_user_id', $user)->orWhere('second_user_id', $user))->update(['status' => 'accepted']);
            abort_unless($changed, 404);
            if ($input['enable'] ?? false) {
                DB::table('im_settings')->updateOrInsert(['user_id' => $user], ['enabled' => true]);
            }
        });

        return $this->response(['accepted' => true]);
    }

    public function invitations(Request $request): JsonResponse
    {
        $user = $this->account($request);
        $rows = DB::table('im_friendships')->where('status', 'pending')->where('inviter_id', '!=', $user)->where(fn ($q) => $q->where('first_user_id', $user)->orWhere('second_user_id', $user))->get();
        $items = [];
        foreach ($rows as $row) {
            $sender = User::find($row->inviter_id);
            if ($sender) {
                $items[] = ['id' => (string) $row->id, 'accountId' => $this->accountId($sender->id), 'displayName' => $sender->name];
            }
        }

        $groups = [];
        if ($this->available()) {
            $rows = DB::table('im_members as m')->join('im_conversations as c', 'c.id', '=', 'm.conversation_id')->join('users as u', 'u.id', '=', 'c.creator_id')->where('m.user_id', $user)->where('m.status', 'pending')->where('c.type', 'group')->select('c.id', 'c.title', 'c.creator_id', 'u.name', 'm.invite_id')->get();
            foreach ($rows as $row) {
                $groups[] = ['id' => $row->id, 'inviteId' => $row->invite_id, 'title' => $this->decrypt($row->title, 'title:'.$row->id), 'creatorId' => $this->accountId((int) $row->creator_id), 'creatorName' => $row->name];
            }
        }

        return $this->response(['items' => $items, 'groups' => $groups, 'groupsUnavailable' => ! $this->available()]);
    }

    public function declineFriend(Request $request, int $friendship): JsonResponse
    {
        $user = $this->account($request);
        $removed = DB::table('im_friendships')->where('id', $friendship)->where('status', 'pending')->where('inviter_id', '!=', $user)->where(fn ($q) => $q->where('first_user_id', $user)->orWhere('second_user_id', $user))->delete();
        abort_unless($removed, 404);

        return $this->response(['declined' => true]);
    }

    public function withdrawFriend(Request $request): JsonResponse
    {
        $user = $this->account($request);
        $this->enabled($user);
        $input = $request->validate(['email' => 'required|email|max:255']);
        $other = User::where('email', $input['email'])->first();
        if ($other && $other->id !== $user) {
            DB::table('im_friendships')->where('first_user_id', min($user, $other->id))->where('second_user_id', max($user, $other->id))->where('inviter_id', $user)->where('status', 'pending')->delete();
        }

        return $this->response(['acknowledged' => true]);
    }

    private function changeFriendship(int $user, int $friendship, string $action): void
    {
        DB::transaction(function () use ($user, $friendship, $action) {
            $pair = DB::table('im_friendships')->where('id', $friendship)->where(fn ($q) => $q->where('first_user_id', $user)->orWhere('second_user_id', $user))->first();
            abort_unless($pair, 404);
            $identity = 'direct:'.$pair->first_user_id.':'.$pair->second_user_id;
            DB::table('im_conversations')->where('identity', $identity)->lockForUpdate()->first();
            $query = DB::table('im_friendships')->where('id', $friendship);
            if ($action === 'block') {
                $changed = $query->whereIn('status', ['accepted', 'pending'])->update(['status' => 'blocked', 'blocked_by' => $user]);
            } elseif ($action === 'unblock') {
                $changed = $query->where('status', 'blocked')->where('blocked_by', $user)->delete();
            } else {
                $changed = $query->where('status', 'accepted')->delete();
            }
            abort_unless($changed, 404);
        });
    }

    public function removeFriend(Request $request, int $friendship): JsonResponse
    {
        $user = $this->account($request);
        $this->enabled($user);
        $this->changeFriendship($user, $friendship, 'remove');

        return $this->response(['removed' => true]);
    }

    public function blockFriend(Request $request, int $friendship): JsonResponse
    {
        $user = $this->account($request);
        $this->enabled($user);
        $this->changeFriendship($user, $friendship, 'block');

        return $this->response(['blocked' => true]);
    }

    public function unblockFriend(Request $request, int $friendship): JsonResponse
    {
        $user = $this->account($request);
        $this->enabled($user);
        $this->changeFriendship($user, $friendship, 'unblock');

        return $this->response(['unblocked' => true]);
    }

    private function blockedDirectIds(int $user): array
    {
        return app(InstantMessageAccess::class)->blockedDirectIds($user);
    }

    private function acceptedFriends(int $user): array
    {
        $friends = [];
        foreach (DB::table('im_friendships')->where('status', 'accepted')->where(fn ($q) => $q->where('first_user_id', $user)->orWhere('second_user_id', $user))->get() as $row) {
            $id = (int) ((int) $row->first_user_id === $user ? $row->second_user_id : $row->first_user_id);
            $friends[$this->accountId($id)] = $id;
        }

        return $friends;
    }

    private function conversationShape(object $row, int $user): array
    {
        $members = [];
        if ($row->status === 'active') {
            $members = DB::table('im_members as m')->join('users as u', 'u.id', '=', 'm.user_id')->where('m.conversation_id', $row->id)->whereIn('m.status', ['active', 'pending'])->select('u.id', 'u.name', 'm.status')->get()->map(fn ($member) => ['accountId' => $this->accountId((int) $member->id), 'displayName' => $member->name, 'membership' => $member->status])->all();
        }

        $readCursor = $row->status === 'active' ? (string) (DB::table('im_read_states')->where('conversation_id', $row->id)->where('user_id', $user)->value('sequence') ?? 0) : null;

        return ['id' => $row->id, 'type' => $row->type, 'title' => $row->title === null ? null : $this->decrypt($row->title, 'title:'.$row->id), 'membership' => $row->status, 'inviteId' => $row->invite_id ?? null, 'creatorId' => $this->accountId((int) $row->creator_id), 'members' => $members, 'readCursor' => $readCursor];
    }

    public function conversations(Request $request): JsonResponse
    {
        $user = $this->account($request);
        $this->enabled($user);
        $rows = DB::table('im_conversations as c')->join('im_members as m', 'c.id', '=', 'm.conversation_id')->where('m.user_id', $user)->whereIn('m.status', ['active', 'pending'])->whereNotIn('c.id', $this->blockedDirectIds($user))->select('c.*', 'm.status', 'm.invite_id')->orderBy('c.created_at')->get();

        return $this->response(['items' => $rows->map(fn ($row) => $this->conversationShape($row, $user))->all()]);
    }

    public function createConversation(Request $request): JsonResponse
    {
        $user = $this->account($request);
        $this->enabled($user);
        $input = $request->validate(['type' => 'required|in:self,direct,group', 'operationId' => 'required_if:type,group|uuid', 'memberIds' => 'sometimes|array|max:20', 'memberIds.*' => 'required|string|size:64|distinct', 'title' => 'nullable|string|max:160']);
        $members = $input['memberIds'] ?? [];
        abort_unless(match ($input['type']) {
            'self' => count($members) === 0, 'direct' => count($members) === 1, 'group' => count($members) >= 2 && ! empty($input['title'])
        }, 422);
        $canonicalMembers = $members;
        sort($canonicalMembers);
        $spec = $input['type'] === 'group' ? json_encode(['members' => $canonicalMembers, 'title' => $input['title']], JSON_THROW_ON_ERROR) : null;
        if ($input['type'] === 'group' && ($existing = DB::table('im_conversations')->where('identity', 'group:'.$input['operationId'])->first())) {
            abort_unless((int) $existing->creator_id === $user && DB::table('im_members')->where('conversation_id', $existing->id)->where('user_id', $user)->where('status', 'active')->exists(), 404);
            abort_unless(hash_equals($this->decrypt($existing->request_spec, 'request:'.$existing->id), $spec), 409);
            $existing->status = 'active';

            return $this->response($this->conversationShape($existing, $user), 201);
        }
        $friends = $this->acceptedFriends($user);
        abort_if(count(array_diff($members, array_keys($friends))) > 0, 422, 'Select accepted friends.');
        $ids = array_map(fn ($id) => $friends[$id], $members);
        sort($ids);
        $identity = match ($input['type']) {
            'self' => 'self:'.$user, 'direct' => 'direct:'.min($user, $ids[0]).':'.max($user, $ids[0]), 'group' => 'group:'.$input['operationId']
        };
        $id = (string) Str::uuid();
        $title = $input['type'] === 'group' ? $this->encrypt($input['title'], 'title:'.$id) : null;
        $row = DB::transaction(function () use ($user, $input, $identity, $id, $title, $ids, $spec) {
            User::whereKey($input['type'] === 'direct' ? min($user, $ids[0]) : $user)->lockForUpdate()->firstOrFail();
            if ($identity && ($existing = DB::table('im_conversations')->where('identity', $identity)->first())) {
                abort_unless(DB::table('im_members')->where('conversation_id', $existing->id)->where('user_id', $user)->where('status', 'active')->exists(), 404);
                if ($input['type'] === 'group') {
                    abort_unless((int) $existing->creator_id === $user && hash_equals($this->decrypt($existing->request_spec, 'request:'.$existing->id), $spec), 409);
                }

                return $existing;
            }
            DB::table('im_conversations')->insert(['id' => $id, 'type' => $input['type'], 'creator_id' => $user, 'identity' => $identity, 'title' => $title, 'request_spec' => $spec === null ? null : $this->encrypt($spec, 'request:'.$id), 'created_at' => now()]);
            DB::table('im_members')->insert(['conversation_id' => $id, 'user_id' => $user, 'status' => 'active', 'after_sequence' => 0]);
            foreach ($ids as $member) {
                $inviteId = $input['type'] === 'group' ? (string) Str::uuid() : null;
                DB::table('im_members')->insert(['conversation_id' => $id, 'user_id' => $member, 'status' => $input['type'] === 'group' ? 'pending' : 'active', 'invite_id' => $inviteId, 'after_sequence' => 0]);
                if ($inviteId) {
                    app(InstantMessageDelivery::class)->queueGroupInvitation($member, User::findOrFail($user), $id, $inviteId);
                }
            }

            return DB::table('im_conversations')->where('id', $id)->first();
        });
        $row->status = 'active';

        return $this->response($this->conversationShape($row, $user), 201);
    }

    public function acceptConversation(Request $request, string $conversation): JsonResponse
    {
        $user = $this->account($request);
        $input = $request->validate(['operationId' => 'required|uuid', 'inviteId' => 'required|uuid', 'enable' => 'sometimes|boolean']);
        if ($input['enable'] ?? false) {
            $this->cipher();
        } else {
            $this->enabled($user);
        }
        $this->membershipOperation($user, $input['operationId'], 'accept', $conversation, $input['inviteId'], function () use ($conversation, $user, $input) {
            DB::table('im_conversations')->where('id', $conversation)->lockForUpdate()->first() ?? abort(404);
            $changed = DB::table('im_members')->where('conversation_id', $conversation)->where('user_id', $user)->where('status', 'pending')->where('invite_id', $input['inviteId'])->update(['status' => 'active', 'after_sequence' => DB::table('im_messages')->where('conversation_id', $conversation)->max('sequence') ?? 0]);
            abort_unless($changed, 404);
            if ($input['enable'] ?? false) {
                DB::table('im_settings')->updateOrInsert(['user_id' => $user], ['enabled' => true]);
            }
        });

        return $this->response(['accepted' => true]);
    }

    public function leaveConversation(Request $request, string $conversation): JsonResponse
    {
        $user = $this->account($request);
        $input = $request->validate(['operationId' => 'required|uuid', 'inviteId' => 'sometimes|nullable|uuid']);
        $this->membershipOperation($user, $input['operationId'], 'leave', $conversation, $input['inviteId'] ?? null, function () use ($conversation, $user, $input) {
            $row = DB::table('im_conversations')->where('id', $conversation)->lockForUpdate()->first();
            abort_unless($row && $row->type === 'group', 404);
            $member = DB::table('im_members')->where('conversation_id', $conversation)->where('user_id', $user)->first();
            abort_unless($member && in_array($member->status, ['active', 'pending']), 404);
            if ($member->status === 'active') {
                $this->enabled($user);
            } else {
                abort_unless(($input['inviteId'] ?? null) === $member->invite_id, 404);
            }
            $changed = DB::table('im_members')->where('conversation_id', $conversation)->where('user_id', $user)->where('status', $member->status)->update(['status' => 'left']);
            abort_unless($changed, 404);
        });

        return $this->response(['left' => true]);
    }

    public function inviteConversation(Request $request, string $conversation): JsonResponse
    {
        $user = $this->account($request);
        $this->enabled($user);
        $input = $request->validate(['operationId' => 'required|uuid', 'accountId' => 'required|string|size:64']);
        $this->membershipOperation($user, $input['operationId'], 'invite', $conversation, $input['accountId'], function () use ($conversation, $user, $input) {
            $friends = $this->acceptedFriends($user);
            abort_unless(isset($friends[$input['accountId']]), 422, 'Select an accepted friend.');
            $row = DB::table('im_conversations')->where('id', $conversation)->lockForUpdate()->first();
            abort_unless($row && $row->type === 'group' && (int) $row->creator_id === $user, 404);
            $this->member($conversation, $user);
            $target = $friends[$input['accountId']];
            $member = DB::table('im_members')->where('conversation_id', $conversation)->where('user_id', $target)->first();
            abort_if($member && $member->status === 'active', 409);
            $inviteId = (string) Str::uuid();
            DB::table('im_members')->updateOrInsert(['conversation_id' => $conversation, 'user_id' => $target], ['status' => 'pending', 'invite_id' => $inviteId, 'after_sequence' => 0]);
            app(InstantMessageDelivery::class)->queueGroupInvitation($target, User::findOrFail($user), $conversation, $inviteId);
        });

        return $this->response(['invited' => true]);
    }

    public function removeMember(Request $request, string $conversation, string $accountId): JsonResponse
    {
        $user = $this->account($request);
        $this->enabled($user);
        $input = $request->validate(['operationId' => 'required|uuid']);
        $this->membershipOperation($user, $input['operationId'], 'remove-member', $conversation, $accountId, function () use ($conversation, $user, $accountId) {
            $room = DB::table('im_conversations')->where('id', $conversation)->lockForUpdate()->first();
            abort_unless($room && $room->type === 'group' && (int) $room->creator_id === $user, 404);
            $this->member($conversation, $user);
            $target = null;
            foreach (DB::table('im_members')->where('conversation_id', $conversation)->whereIn('status', ['active', 'pending'])->where('user_id', '!=', $user)->pluck('user_id') as $id) {
                if (hash_equals($this->accountId((int) $id), $accountId)) {
                    $target = (int) $id;
                    break;
                }
            }
            abort_unless($target, 404);
            DB::table('im_members')->where('conversation_id', $conversation)->where('user_id', $target)->update(['status' => 'left']);
        });

        return $this->response(['removed' => true]);
    }

    private function membershipOperation(int $user, string $operation, string $action, string $conversation, ?string $argument, \Closure $apply): void
    {
        DB::transaction(function () use ($user, $operation, $action, $conversation, $argument, $apply) {
            User::whereKey($user)->lockForUpdate()->firstOrFail();
            $existing = DB::table('im_operations')->where('user_id', $user)->where('operation_id', $operation)->first();
            if ($existing) {
                abort_unless($existing->action === $action && $existing->conversation_id === $conversation && $existing->argument === $argument, 409);

                return;
            }
            $apply();
            DB::table('im_operations')->insert(['user_id' => $user, 'operation_id' => $operation, 'action' => $action, 'conversation_id' => $conversation, 'argument' => $argument]);
        });
    }

    public function operation(Request $request, string $operation): JsonResponse
    {
        $user = $this->account($request);
        $receipt = DB::table('im_operations')->where('user_id', $user)->where('operation_id', $operation)->first();
        abort_unless($receipt, 404);

        return $this->response(['operationId' => $receipt->operation_id, 'action' => $receipt->action, 'conversationId' => $receipt->conversation_id, 'accountId' => in_array($receipt->action, ['invite', 'remove-member']) ? $receipt->argument : null, 'inviteId' => in_array($receipt->action, ['accept', 'leave']) ? $receipt->argument : null, 'applied' => true]);
    }

    private function member(string $conversation, int $user): object
    {
        return app(InstantMessageAccess::class)->member($conversation, $user);
    }

    private function messageShape(object $row): array
    {
        return ['id' => $row->id, 'cursor' => (string) $row->sequence, 'conversationId' => $row->conversation_id, 'senderId' => $this->accountId($row->sender_id), 'body' => $this->decrypt($row->body, 'message:'.$row->conversation_id.':'.$row->id), 'gifId' => $row->gif_id === null ? null : $this->decrypt($row->gif_id, 'gif:'.$row->conversation_id.':'.$row->id), 'parentId' => $row->parent_id, 'createdAt' => $row->created_at, 'attachments' => InstantMessageAttachments::forMessage($row->id)];
    }

    public function markRead(Request $request, string $conversation): JsonResponse
    {
        $user = $this->account($request);
        $this->enabled($user);
        $input = $request->validate(['messageId' => 'required|uuid', 'sourceDeviceId' => 'sometimes|nullable|uuid']);
        $sequence = DB::transaction(function () use ($conversation, $input, $user) {
            DB::table('im_conversations')->where('id', $conversation)->lockForUpdate()->first() ?? abort(404);
            $message = app(InstantMessageAccess::class)->visibleMessage($conversation, $input['messageId'], $user);
            $current = (int) DB::table('im_read_states')->where('user_id', $user)->where('conversation_id', $conversation)->value('sequence');
            $sequence = max($current, (int) $message->sequence);
            DB::table('im_read_states')->updateOrInsert(['user_id' => $user, 'conversation_id' => $conversation], ['sequence' => $sequence]);
            if ($sequence > $current) {
                $eventId = (string) Str::uuid();
                DB::table('im_events')->insert(['recipient_id' => $user, 'actor_id' => $user, 'source_device_id' => $input['sourceDeviceId'] ?? null, 'conversation_id' => $conversation, 'message_id' => $message->id, 'event_id' => $eventId, 'kind' => 'read', 'parent_id' => $message->parent_id, 'created_at' => now()]);
                DB::afterCommit(fn () => app(InstantMessageDelivery::class)->publishEvent($eventId));
            }

            return $sequence;
        });

        return $this->response(['cursor' => (string) $sequence]);
    }

    public function events(Request $request): JsonResponse
    {
        $user = $this->account($request);
        $this->enabled($user);
        $input = $request->validate(['after' => 'sometimes|integer|min:0']);
        $events = DB::table('im_events as e')->join('im_members as m', function ($join) use ($user) {
            $join->on('m.conversation_id', '=', 'e.conversation_id')->where('m.user_id', '=', $user)->where('m.status', '=', 'active');
        })->join('im_messages as msg', 'msg.id', '=', 'e.message_id')->where('e.recipient_id', $user)->whereNotIn('e.conversation_id', $this->blockedDirectIds($user))->where('e.sequence', '>', $input['after'] ?? 0)->whereColumn('msg.sequence', '>', 'm.after_sequence')->orderBy('e.sequence')->limit(100)->select('e.*')->get();

        return $this->response(['items' => $events->map(fn ($event) => ['type' => 'im.'.$event->kind, 'cursor' => (string) $event->sequence, 'conversationId' => $event->conversation_id, 'messageId' => $event->message_id, 'parentId' => $event->parent_id, 'senderId' => $this->accountId((int) $event->actor_id), 'sourceDeviceId' => $event->source_device_id, 'createdAt' => $event->created_at])->all()]);
    }

    public function messages(Request $request, string $conversation): JsonResponse
    {
        $user = $this->account($request);
        $this->enabled($user);
        $member = $this->member($conversation, $user);
        $options = $request->validate(['parentId' => 'sometimes|nullable|uuid', 'after' => 'sometimes|integer|min:0']);
        $query = DB::table('im_messages')->where('conversation_id', $conversation)->where('sequence', '>', $member->after_sequence);
        if (! empty($options['parentId'])) {
            abort_unless((clone $query)->where('id', $options['parentId'])->whereNull('parent_id')->exists(), 404);
            $query->where('parent_id', $options['parentId']);
        } else {
            $query->whereNull('parent_id');
        }
        $rows = $query->where('sequence', '>', $options['after'] ?? 0)->orderBy('sequence')->limit(500)->get();

        return $this->response(['items' => $rows->map(fn ($row) => $this->messageShape($row))->all()]);
    }

    public function send(Request $request, string $conversation): JsonResponse
    {
        $user = $this->account($request);
        $this->enabled($user);
        $input = $request->validate(['id' => 'required|uuid', 'body' => 'nullable|string|max:50000', 'gifId' => ['sometimes', 'nullable', 'string', 'regex:/\A[A-Za-z0-9]{1,100}\z/'], 'attachmentIds' => 'sometimes|array|max:10', 'attachmentIds.*' => 'uuid|distinct', 'parentId' => 'sometimes|nullable|uuid', 'sourceDeviceId' => 'sometimes|nullable|uuid']);
        $input['body'] = $input['body'] ?? '';
        $input['attachmentIds'] = $input['attachmentIds'] ?? [];
        abort_if($input['body'] === '' && $input['attachmentIds'] === [] && ($input['gifId'] ?? null) === null, 422, 'Write a message or attach a file.');
        [$row, $fresh] = DB::transaction(function () use ($conversation, $user, $input) {
            $room = DB::table('im_conversations')->where('id', $conversation)->lockForUpdate()->first() ?? abort(404);
            $member = $this->member($conversation, $user);
            if ($room->type === 'direct') {
                $other = DB::table('im_members')->where('conversation_id', $conversation)->where('user_id', '!=', $user)->value('user_id');
                abort_unless($other && DB::table('im_friendships')->where('first_user_id', min($user, $other))->where('second_user_id', max($user, $other))->where('status', 'accepted')->exists(), 403, 'An accepted friendship is required.');
            }
            $existing = DB::table('im_messages')->where('id', $input['id'])->first();
            if ($existing) {
                $attachmentIds = DB::table('im_attachments')->where('message_id', $existing->id)->orderBy('position')->pluck('id')->all();
                $existingGif = $existing->gif_id === null ? null : $this->decrypt($existing->gif_id, 'gif:'.$conversation.':'.$existing->id);
                abort_unless($existing->conversation_id === $conversation && (int) $existing->sender_id === $user && $existing->sequence > $member->after_sequence && $existing->parent_id === ($input['parentId'] ?? null) && $existing->source_device_id === ($input['sourceDeviceId'] ?? null) && $existingGif === ($input['gifId'] ?? null) && $attachmentIds === $input['attachmentIds'] && hash_equals($this->decrypt($existing->body, 'message:'.$conversation.':'.$existing->id), $input['body']), 409);

                return [$existing, false];
            }
            if (! empty($input['parentId'])) {
                abort_unless(DB::table('im_messages')->where('id', $input['parentId'])->where('conversation_id', $conversation)->where('sequence', '>', $member->after_sequence)->whereNull('parent_id')->exists(), 404);
            }
            $body = $this->encrypt($input['body'], 'message:'.$conversation.':'.$input['id']);
            $acceptedAt = now();
            $gif = ($input['gifId'] ?? null) === null ? null : $this->encrypt($input['gifId'], 'gif:'.$conversation.':'.$input['id']);
            DB::table('im_messages')->insert(['id' => $input['id'], 'conversation_id' => $conversation, 'sender_id' => $user, 'parent_id' => $input['parentId'] ?? null, 'source_device_id' => $input['sourceDeviceId'] ?? null, 'body' => $body, 'gif_id' => $gif, 'created_at' => $acceptedAt]);
            InstantMessageAttachments::bind($conversation, $user, $input['id'], $input['attachmentIds'], $acceptedAt);
            $message = DB::table('im_messages')->where('id', $input['id'])->first();
            foreach (DB::table('im_members')->where('conversation_id', $conversation)->where('status', 'active')->pluck('user_id') as $recipient) {
                try {
                    app(InstantMessageAccess::class)->visibleMessage($conversation, $input['id'], (int) $recipient);
                } catch (HttpException $exception) {
                    if ($exception->getStatusCode() === 404) {
                        continue;
                    }
                    throw $exception;
                }
                DB::table('im_events')->insert(['recipient_id' => $recipient, 'actor_id' => $user, 'source_device_id' => $input['sourceDeviceId'] ?? null, 'conversation_id' => $conversation, 'message_id' => $input['id'], 'event_id' => $input['id'], 'kind' => 'message', 'parent_id' => $input['parentId'] ?? null, 'created_at' => now()]);
                app(InstantMessageDelivery::class)->queueMessage((int) $recipient, $user, $message);
            }

            return [$message, true];
        });

        if ($fresh) {
            app(InstantMessageDelivery::class)->publishEvent($row->id);
        }

        return $this->response($this->messageShape($row), 201);
    }
}

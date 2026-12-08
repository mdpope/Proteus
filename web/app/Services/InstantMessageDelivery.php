<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Throwable;

class InstantMessageDelivery
{
    /** Called within the message transaction; records contain no message content. */
    public function queueMessage(int $recipient, int $sender, object $message): void
    {
        if ($recipient === $sender || ! DB::table('im_settings')->where('user_id', $recipient)->where('enabled', true)->exists()) {
            return;
        }
        $access = app(InstantMessageAccess::class);
        $notification = ['eventId' => $message->id, 'type' => 'im.message', 'title' => 'Instant Messages', 'body' => 'New instant message', 'occurredAt' => now()->utc()->toISOString(), 'read' => false, 'silent' => false, 'sound' => true, 'destination' => ['kind' => 'instant-message', 'accountId' => $access->accountId($recipient), 'conversationId' => $message->conversation_id, 'messageId' => $message->id, 'parentId' => $message->parent_id]];
        $this->queueNotice($recipient, $notification);
    }

    public function queueFriendInvitation(int $recipient, User $sender, int $friendship): void
    {
        $name = mb_substr(trim(preg_replace('/[\x00-\x1f\x7f]+/u', ' ', $sender->name)), 0, 100);
        $notification = ['eventId' => (string) Str::uuid(), 'type' => 'im.invitation', 'title' => 'Friend invitation', 'body' => $name.' invited you to Instant Messages.', 'occurredAt' => now()->utc()->toISOString(), 'read' => false, 'silent' => false, 'sound' => true, 'destination' => ['kind' => 'im-invitation', 'accountId' => app(InstantMessageAccess::class)->accountId($recipient), 'friendshipId' => (string) $friendship]];
        $this->queueNotice($recipient, $notification);
    }

    public function queueGroupInvitation(int $recipient, User $sender, string $conversation, string $inviteId): void
    {
        $name = mb_substr(trim(preg_replace('/[\x00-\x1f\x7f]+/u', ' ', $sender->name)), 0, 100);
        $notification = ['eventId' => $inviteId, 'type' => 'im.group-invitation', 'title' => 'Group invitation', 'body' => $name.' invited you to a private group.', 'occurredAt' => now()->utc()->toISOString(), 'read' => false, 'silent' => false, 'sound' => true, 'destination' => ['kind' => 'im-group-invitation', 'accountId' => app(InstantMessageAccess::class)->accountId($recipient), 'conversationId' => $conversation, 'inviteId' => $inviteId]];
        $this->queueNotice($recipient, $notification);
    }

    private function queueNotice(int $recipient, array $notification): void
    {
        $user = User::find($recipient);
        if (! $user) {
            return;
        }
        $records = app(AppRecords::class);
        $id = (string) Str::uuid();
        $time = now()->utc()->format('Y-m-d H:i:s');
        DB::table('app_records')->insert(['id' => $id, 'user_id' => $recipient, 'kind' => 'notifications', 'revision' => 1, 'payload' => encrypt(json_encode($notification, JSON_THROW_ON_ERROR)), 'created_at' => $time, 'updated_at' => $time]);
        foreach ($records->all($user, 'push-subscriptions') as $subscription) {
            $payload = ['subscriptionId' => $subscription['id'], 'notificationId' => $id, 'attempts' => 0, 'state' => 'pending'];
            DB::table('app_records')->insert(['id' => (string) Str::uuid(), 'user_id' => $recipient, 'kind' => 'push-outbox', 'revision' => 1, 'payload' => encrypt(json_encode($payload, JSON_THROW_ON_ERROR)), 'created_at' => $time, 'updated_at' => $time]);
        }
        DB::afterCommit(fn () => app(PushDelivery::class)->deliverPending($user, $id, 5));
    }

    /** Call inside the transaction that changes an authored Scratch. */
    public static function updated(string $conversation, string $messageId, int $actor): void
    {
        $message = DB::table('im_messages')->where('conversation_id', $conversation)->where('id', $messageId)->first();
        abort_unless($message && (int) $message->sender_id === $actor, 404);
        $eventId = (string) Str::uuid();
        foreach (DB::table('im_members')->where('conversation_id', $conversation)->where('status', 'active')->pluck('user_id') as $recipient) {
            try {
                app(InstantMessageAccess::class)->visibleMessage($conversation, $messageId, (int) $recipient);
            } catch (HttpException $exception) {
                if ($exception->getStatusCode() === 404) {
                    continue;
                }
                throw $exception;
            }
            DB::table('im_events')->insert(['recipient_id' => $recipient, 'actor_id' => $actor, 'source_device_id' => null, 'conversation_id' => $conversation, 'message_id' => $messageId, 'event_id' => $eventId, 'kind' => 'updated', 'parent_id' => $message->parent_id, 'created_at' => now()]);
        }
        DB::afterCommit(fn () => app(self::class)->publishEvent($eventId));
    }

    public function publishEvent(string $eventId): void
    {
        $url = config('services.instant_messages.relay_url');
        $secret = config('services.instant_messages.relay_secret');
        if (! is_string($url) || ! preg_match('#\Awss://[a-zA-Z0-9.-]+(?::[0-9]+)?\z#', $url) || ! is_string($secret) || ! preg_match('/\A[a-f0-9]{64}\z/', $secret)) {
            return;
        }
        $access = app(InstantMessageAccess::class);
        $events = DB::table('im_events as e')->where('e.event_id', $eventId)->select('e.*')->get();
        foreach ($events as $event) {
            try {
                $access->enabled((int) $event->recipient_id);
                $access->visibleMessage($event->conversation_id, $event->message_id, (int) $event->recipient_id);
                Http::withToken($secret)->withoutRedirecting()->timeout(2)->post('https://'.substr($url, 6).'/im/publish', ['type' => 'im.'.$event->kind, 'recipientId' => $access->accountId((int) $event->recipient_id), 'cursor' => (string) $event->sequence, 'conversationId' => $event->conversation_id, 'messageId' => $event->message_id, 'parentId' => $event->parent_id, 'senderId' => $access->accountId((int) $event->actor_id), 'sourceDeviceId' => $event->source_device_id]);
            } catch (Throwable) {
                // The committed cursor remains available for silent catch-up.
            }
        }
    }
}

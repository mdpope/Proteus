<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class RemoteDesktopAccess
{
    public function __construct(private RemoteDesktopGateway $gateway) {}

    public function devices(User $user): array
    {
        $owned = $this->owned($user)->orderBy('name')->orderBy('id')->get();
        $grants = DB::table('remote_desktop_grants as grants')
            ->join('remote_desktop_devices as devices', 'devices.id', '=', 'grants.device_id')
            ->join('users as owners', 'owners.id', '=', 'devices.owner_id')
            ->where('grants.viewer_id', $user->id)->whereNotNull('owners.email_verified_at')
            ->whereIn('grants.status', ['pending', 'accepted'])
            ->where(fn ($query) => $query->whereNull('grants.expires_at')->orWhere('grants.expires_at', '>', now()))
            ->orderBy('devices.name')->orderBy('grants.id')
            ->get(['devices.id', 'devices.name', 'devices.platform', 'devices.sharing_mode', 'devices.revision',
                'grants.id as grant_id', 'grants.status', 'grants.permission', 'owners.name as owner_name']);

        return [
            'owned' => $owned->map(fn (object $row) => $this->device($row, true))->all(),
            'shared' => $grants->filter(fn (object $grant) => $grant->status === 'accepted' && $grant->sharing_mode !== 'off')
                ->map(fn (object $grant) => $this->device($grant, false) + ['ownerName' => $grant->owner_name,
                    'access' => $grant->sharing_mode === 'managed' && $grant->permission === 'manage' ? 'manage' : 'request'])->values()->all(),
            'invitations' => $grants->where('status', 'pending')->map(fn (object $grant) => [
                'id' => $grant->grant_id, 'name' => $grant->name, 'ownerName' => $grant->owner_name, 'permission' => $grant->permission,
            ])->values()->all(),
        ];
    }

    /** @param array{installationId: string, name: string, platform: string} $input */
    public function enroll(User $user, array $input, string $key): array
    {
        return DB::transaction(function () use ($user, $input, $key) {
            User::whereKey($user->id)->lockForUpdate()->firstOrFail();
            $existing = $this->owned($user)->where('installation_id', $input['installationId'])->first();
            if ($existing) {
                $this->authorizeInstallation($existing, $key);

                return $this->device($existing, true);
            }
            $row = [
                'id' => (string) Str::uuid(), 'owner_id' => $user->id, 'installation_id' => $input['installationId'],
                'installation_key_hash' => hash('sha256', $key), 'name' => $input['name'], 'platform' => $input['platform'],
                'sharing_mode' => 'off', 'revision' => 1, 'created_at' => now(), 'updated_at' => now(),
            ];
            DB::table('remote_desktop_devices')->insert($row);

            return $this->device((object) $row, true);
        }, 3);
    }

    public function setSharing(User $user, string $id, string $key, string $mode, int $revision): array
    {
        return DB::transaction(function () use ($user, $id, $key, $mode, $revision) {
            $device = $this->ownedDevice($user, $id);
            $this->authorizeInstallation($device, $key);
            abort_if((int) $device->revision !== $revision, 409, 'Sharing settings changed. Reload the computer before trying again.');
            $device->sharing_mode = $mode;
            $device->revision = $revision + 1;
            $this->owned($user)->where('id', $id)->update([
                'sharing_mode' => $mode, 'revision' => $device->revision, 'updated_at' => now(),
            ]);
            if ($mode === 'off') {
                $this->endSessions(DB::table('remote_desktop_sessions')->where('device_id', $id));
            }

            return $this->device($device, true);
        }, 3);
    }

    public function grants(User $user, string $id): array
    {
        abort_unless($this->owned($user)->where('id', $id)->exists(), 404);

        return DB::table('remote_desktop_grants as grants')->join('users as viewers', 'viewers.id', '=', 'grants.viewer_id')
            ->where('grants.device_id', $id)->whereIn('grants.status', ['pending', 'accepted'])->whereNotNull('viewers.email_verified_at')
            ->where(fn ($query) => $query->whereNull('grants.expires_at')->orWhere('grants.expires_at', '>', now()))
            ->orderBy('viewers.name')->orderBy('grants.id')->get(['grants.id', 'grants.permission', 'grants.status', 'viewers.name', 'viewers.email'])->all();
    }

    public function invite(User $user, string $id, string $email, string $permission): void
    {
        DB::transaction(function () use ($user, $id, $email, $permission) {
            $this->ownedDevice($user, $id);
            $viewer = User::where('email', $email)->whereNotNull('email_verified_at')->first();
            if (! $viewer) {
                return;
            }
            $query = DB::table('remote_desktop_grants')->where('device_id', $id)->where('viewer_id', $viewer->id);
            $previous = $query->first();
            if ($previous?->status === 'accepted' && $previous->permission === $permission) {
                return;
            }
            // Sharing with your own Life account is consent by the same person.
            $self = $viewer->id === $user->id;
            $values = ['id' => (string) Str::uuid(), 'permission' => $permission, 'status' => $self ? 'accepted' : 'pending',
                'expires_at' => $self ? null : now()->addDays(7), 'updated_at' => now()];
            if ($previous) {
                $query->update($values);
            } else {
                DB::table('remote_desktop_grants')->insert($values + ['device_id' => $id, 'viewer_id' => $viewer->id, 'created_at' => now()]);
            }
        }, 3);
    }

    public function answer(User $viewer, string $id, bool $accept): void
    {
        $changed = DB::table('remote_desktop_grants')->where('id', $id)->where('viewer_id', $viewer->id)
            ->where('status', 'pending')->where('expires_at', '>', now())
            ->update(['status' => $accept ? 'accepted' : 'declined', 'expires_at' => null, 'updated_at' => now()]);
        abort_unless($changed, 404);
    }

    public function revoke(User $owner, string $device, string $grant): void
    {
        DB::transaction(function () use ($owner, $device, $grant) {
            $this->ownedDevice($owner, $device);
            $viewer = DB::table('remote_desktop_grants')->where('device_id', $device)->where('id', $grant)->value('viewer_id');
            $changed = DB::table('remote_desktop_grants')->where('device_id', $device)->where('id', $grant)
                ->whereIn('status', ['accepted', 'pending'])->update(['status' => 'revoked', 'expires_at' => null, 'updated_at' => now()]);
            abort_unless($changed, 404);
            $this->endSessions(DB::table('remote_desktop_sessions')->where('device_id', $device)->where('viewer_id', $viewer));
        }, 3);
    }

    /**
     * Prepares the enrolled installation's companion: a MeshCentral device group and
     * short-lived download tickets. Only the installation key holder can ask.
     *
     * @return array{agentUrl: string, settingsUrl: string, agentConnected: bool, online: bool}
     */
    public function agent(User $owner, string $id, string $key, string $architecture): array
    {
        $device = $this->ownedDevice($owner, $id);
        $this->authorizeInstallation($device, $key);
        abort_if($device->sharing_mode === 'off', 409, 'Turn on Remote Desktop sharing before starting its service.');
        abort_unless(str_starts_with($architecture, $device->platform.'-'), 422, 'Choose an agent for the enrolled computer platform.');
        $prepared = $this->gateway->call('enroll', ['deviceId' => $device->id, 'name' => $device->name]);
        $origin = $this->gateway->publicOrigin();
        $ticket = rawurlencode((string) $prepared['agentTicket']);
        $nodes = collect($prepared['nodes'] ?? []);

        return [
            'agentUrl' => $origin.'/proteus/agent?arch='.rawurlencode($architecture).'&t='.$ticket,
            'settingsUrl' => $origin.'/proteus/msh?t='.$ticket,
            'agentConnected' => $nodes->count() === 1,
            'online' => $nodes->count() === 1 && $nodes->first()['online'] === true,
        ];
    }

    /**
     * Opens one desktop viewing session for a viewer with an accepted grant.
     *
     * @return array{id: string, url: string, attended: bool, expiresAt: string}
     */
    public function openSession(User $viewer, string $id, string $client): array
    {
        $row = DB::table('remote_desktop_devices as devices')
            ->join('remote_desktop_grants as grants', 'grants.device_id', '=', 'devices.id')
            ->join('users as owners', 'owners.id', '=', 'devices.owner_id')
            ->where('devices.id', $id)->where('grants.viewer_id', $viewer->id)->where('grants.status', 'accepted')
            ->whereNotNull('owners.email_verified_at')
            ->first(['devices.id', 'devices.owner_id', 'devices.sharing_mode', 'grants.permission']);
        abort_unless($row, 404);
        abort_if($row->sharing_mode === 'off', 409, 'Sharing is off on this computer. Ask its owner to turn it on.');
        $attended = ! ($row->sharing_mode === 'managed' && $row->permission === 'manage');
        $minutes = 60;
        $opened = $this->gateway->call('session', [
            'deviceId' => $row->id, 'attended' => $attended, 'minutes' => $minutes,
            'guestName' => Str::limit(($viewer->name ?: 'Proteus viewer').' · '.$client, 60, ''),
        ]);
        $session = (string) Str::uuid();
        DB::table('remote_desktop_sessions')->insert([
            'id' => $session, 'device_id' => $row->id, 'viewer_id' => $viewer->id, 'share_public_id' => (string) $opened['publicId'],
            'attended' => $attended, 'expires_at' => now()->addMinutes($minutes), 'created_at' => now(), 'updated_at' => now(),
        ]);

        return [
            'id' => $session,
            'url' => $opened['enterUrl'].'?t='.rawurlencode((string) $opened['enterTicket']),
            'attended' => $attended,
            'expiresAt' => now()->addMinutes($minutes)->toIso8601String(),
        ];
    }

    public function closeSession(User $user, string $session): void
    {
        $query = DB::table('remote_desktop_sessions as sessions')
            ->join('remote_desktop_devices as devices', 'devices.id', '=', 'sessions.device_id')
            ->where('sessions.id', $session)->whereNull('sessions.ended_at')
            ->where(fn ($query) => $query->where('sessions.viewer_id', $user->id)->orWhere('devices.owner_id', $user->id));
        abort_unless($query->exists(), 404);
        $this->endSessions(DB::table('remote_desktop_sessions')->where('id', $session));
    }

    /**
     * Ends live MeshCentral shares before recording the end, so revocation stops pixels.
     */
    private function endSessions(Builder $sessions): void
    {
        foreach ((clone $sessions)->whereNull('ended_at')->get(['id', 'device_id', 'share_public_id']) as $session) {
            try {
                $this->gateway->call('end', ['deviceId' => $session->device_id, 'publicId' => $session->share_public_id]);
            } catch (\Throwable $exception) {
                // Leave it open so a later revocation or session close can retry.
                report($exception);

                continue;
            }
            DB::table('remote_desktop_sessions')->where('id', $session->id)->update(['ended_at' => now(), 'updated_at' => now()]);
        }
    }

    private function owned(User $owner): Builder
    {
        return DB::table('remote_desktop_devices')->where('owner_id', $owner->id);
    }

    private function ownedDevice(User $owner, string $id): object
    {
        $device = $this->owned($owner)->where('id', $id)->lockForUpdate()->first();
        abort_unless($device, 404);

        return $device;
    }

    private function authorizeInstallation(object $device, string $key): void
    {
        abort_unless(hash_equals($device->installation_key_hash, hash('sha256', $key)), 403, 'Change sharing on the enrolled desktop.');
    }

    private function device(object $row, bool $owned): array
    {
        return ['id' => $row->id, 'name' => $row->name, 'platform' => $row->platform,
            'sharingMode' => $row->sharing_mode, 'revision' => (int) $row->revision, 'owned' => $owned]
            + ($owned ? ['installationId' => $row->installation_id] : []);
    }
}

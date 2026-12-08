<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\RemoteDesktopAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class RemoteDesktopController extends Controller
{
    public function __construct(private RemoteDesktopAccess $access) {}

    public function index(Request $request): JsonResponse
    {
        return $this->data($this->access->devices($this->member($request)));
    }

    public function enroll(Request $request): JsonResponse
    {
        $owner = $this->member($request);
        $input = $request->validate([
            'installationId' => ['required', 'uuid'],
            'name' => ['required', 'string', 'max:120'],
            'platform' => ['required', 'in:darwin,win32,linux'],
        ]);

        return $this->data($this->access->enroll($owner, $input, $this->installationKey($request)));
    }

    public function share(Request $request, string $device): JsonResponse
    {
        $owner = $this->member($request);
        $input = $request->validate([
            'mode' => ['required', 'in:off,attended,managed'],
            'expectedRevision' => ['required', 'integer', 'min:1'],
        ]);

        return $this->data($this->access->setSharing($owner, $device, $this->installationKey($request), $input['mode'], (int) $input['expectedRevision']));
    }

    public function grants(Request $request, string $device): JsonResponse
    {
        return $this->data(['items' => $this->access->grants($this->member($request), $device)]);
    }

    public function invite(Request $request, string $device): JsonResponse
    {
        $owner = $this->member($request);
        $input = $request->validate([
            'self' => ['sometimes', 'boolean'],
            'email' => ['required_unless:self,true', 'email', 'max:254'],
            'permission' => ['required', 'in:request,manage'],
        ]);
        $email = ($input['self'] ?? false) ? $owner->email : $input['email'];
        $this->access->invite($owner, $device, Str::lower($email), $input['permission']);

        return $this->data(['received' => true], 202);
    }

    public function answer(Request $request, string $invitation): JsonResponse
    {
        $viewer = $this->member($request);
        $input = $request->validate(['decision' => ['required', 'in:accept,decline']]);
        $this->access->answer($viewer, $invitation, $input['decision'] === 'accept');

        return $this->data(['saved' => true]);
    }

    public function revoke(Request $request, string $device, string $grant): JsonResponse
    {
        $this->access->revoke($this->member($request), $device, $grant);

        return $this->data(['saved' => true]);
    }

    public function agent(Request $request, string $device): JsonResponse
    {
        $owner = $this->member($request);
        $input = $request->validate(['architecture' => ['required', 'in:darwin-arm64,darwin-x64,linux-x64,win32-x64,win32-arm64']]);

        return $this->data($this->access->agent($owner, $device, $this->installationKey($request), $input['architecture']));
    }

    public function connect(Request $request, string $device): JsonResponse
    {
        $viewer = $this->member($request);
        $input = $request->validate(['client' => ['required', 'string', 'max:40']]);

        return $this->data($this->access->openSession($viewer, $device, $input['client']), 201);
    }

    public function disconnect(Request $request, string $session): JsonResponse
    {
        $this->access->closeSession($this->member($request), $session);

        return $this->data(['ended' => true]);
    }

    private function member(Request $request): User
    {
        $user = $request->user();
        abort_unless($user->email_verified_at !== null, 403, 'Verify your Life email to use Remote Desktop.');
        abort_unless(config('services.remote_desktop.access_enabled') === true, 503, 'Remote Desktop is unavailable on this Life service.');
        if ($request->has('expectedAccountId')) {
            $expected = $request->input('expectedAccountId');
            abort_unless(is_string($expected) && hash_equals(hash_hmac('sha256', 'proteus-life:'.$user->id, config('app.key')), $expected), 409);
        }

        return $user;
    }

    private function installationKey(Request $request): string
    {
        $key = $request->header('X-Proteus-Desktop-Key');
        abort_unless(is_string($key) && preg_match('/\A[0-9a-f]{64}\z/', $key), 403, 'A key from this Proteus installation is required.');

        return $key;
    }

    private function data(array $data, int $status = 200): JsonResponse
    {
        return response()->json($data, $status)->header('Cache-Control', 'private, no-store');
    }
}

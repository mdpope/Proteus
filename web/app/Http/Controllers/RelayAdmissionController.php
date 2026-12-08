<?php

namespace App\Http\Controllers;

use App\Services\RelayAdmission;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RelayAdmissionController extends Controller
{
    public function __construct(private RelayAdmission $admission) {}

    public function browser(Request $request): JsonResponse
    {
        $account = hash_hmac('sha256', 'proteus-browser:'.$request->user()->getAuthIdentifier(), config('app.key'));
        abort_unless(hash_equals($account, (string) $request->header('X-Proteus-Account')), 409, 'The website account changed. Reload before connecting.');

        return $this->grant($request, 'in:client');
    }

    public function native(Request $request): JsonResponse
    {
        $this->assertNative($request);

        return $this->grant($request, 'in:client,host');
    }

    public function identity(Request $request): JsonResponse
    {
        $this->assertNative($request);
        $user = $request->user();
        $this->admission->assertAllowed($user);

        return response()->json([
            'accountId' => hash_hmac('sha256', 'proteus-life:'.$user->getAuthIdentifier(), config('app.key')),
            'workspaceId' => (string) $user->current_workspace_id,
            'displayName' => $user->name,
        ])->header('Cache-Control', 'private, no-store');
    }

    private function assertNative(Request $request): void
    {
        $user = $request->user();
        $token = $user->token();
        $clients = array_filter([(string) config('native.client_id'), (string) config('native.desktop_client_id')]);
        abort_unless($request->bearerToken() && $token && in_array((string) $token->client_id, $clients, true)
            && ($user->tokenCan('relay:use') || $user->tokenCan('app:read') || $user->tokenCan('brain:read')), 403, 'Sign in to an authorized Proteus account.');
    }

    private function grant(Request $request, string $roles): JsonResponse
    {
        $input = $request->validate([
            'relay' => 'required|string|max:250',
            'role' => ['required', $roles],
            'host' => 'required|uuid',
            'channel' => 'required|uuid',
        ]);
        if ($input['role'] === 'host') {
            abort_unless((string) $request->user()->token()->client_id === (string) config('native.desktop_client_id'), 403, 'Host registration requires desktop account sign-in.');
        }
        $ticket = $this->admission->issue($request->user(), $input['relay'], $input['role'], $input['host'], $input['channel']);

        return response()->json(['ticket' => $ticket])->header('Cache-Control', 'private, no-store');
    }
}

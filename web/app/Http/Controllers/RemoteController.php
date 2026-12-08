<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class RemoteController extends Controller
{
    private function account(Request $request): string
    {
        return hash_hmac('sha256', 'proteus-browser:'.$request->user()->getAuthIdentifier(), config('app.key'));
    }

    public function index(Request $request): Response
    {
        $relay = config('remote.relay_url');
        $parts = parse_url($relay);
        $local = in_array($parts['host'] ?? '', ['localhost', '127.0.0.1', '[::1]'], true);
        abort_unless($parts && ! isset($parts['user']) && ! isset($parts['pass']) && ! isset($parts['path']) && ! isset($parts['query']) && ! isset($parts['fragment']) && (($parts['scheme'] ?? '') === 'wss' || ($local && ($parts['scheme'] ?? '') === 'ws')), 503, 'Remote relay configuration is unavailable.');
        $messageRelay = config('services.instant_messages.relay_url');
        if (is_string($messageRelay) && $messageRelay !== $relay && preg_match('#\Awss://[a-zA-Z0-9.-]+(?::[0-9]+)?\z#', $messageRelay)) {
            $relay .= ' '.$messageRelay;
        }

        return response()->view('remote', ['remoteAccount' => $this->account($request), 'remoteRelay' => config('remote.relay_url')])
            ->header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self' {$relay} https://api.dictionaryapi.dev https://api.giphy.com; img-src 'self' data: blob: https://*.giphy.com; frame-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
            ->header('Cache-Control', 'no-store, private');
    }

    public function session(Request $request): JsonResponse
    {
        return response()->json(['account' => $this->account($request)])->header('Cache-Control', 'no-store, private');
    }
}

<?php

return [

    'remote_desktop' => [
        'access_enabled' => env('PROTEUS_REMOTE_DESKTOP_ACCESS_ENABLED', false),
        // Loopback admin listener of the MeshCentral gateway and its shared signing secret.
        'gateway_url' => env('PROTEUS_REMOTE_DESKTOP_GATEWAY_URL'),
        'gateway_secret' => env('PROTEUS_REMOTE_DESKTOP_GATEWAY_SECRET'),
        'public_origin' => env('PROTEUS_REMOTE_DESKTOP_ORIGIN', 'https://meshcentral.proteus.example'),
    ],

    // Supplied to the running service by an independent workload identity; never commit a token.
    'instant_messages' => [
        'enabled' => env('IM_SERVICE_ENABLED', false),
        'provider' => env('IM_KEY_PROVIDER', 'transit'),
        'keyring_path' => env('IM_KEYRING_PATH'),
        'endpoint' => env('IM_TRANSIT_ENDPOINT'),
        'mount' => env('IM_TRANSIT_MOUNT', 'transit'),
        'key' => env('IM_TRANSIT_KEY'),
        'token' => env('IM_TRANSIT_TOKEN'),
        'relay_url' => env('IM_RELAY_URL'),
        'relay_secret' => env('IM_RELAY_SECRET'),
        'giphy_public_key' => env('IM_GIPHY_PUBLIC_KEY'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];

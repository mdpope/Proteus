<?php

return [
    'relay_url' => env('PROTEUS_BROWSER_RELAY_URL', 'wss://relay.proteus.example'),
    'relay_signing_seed' => env('PROTEUS_RELAY_SIGNING_SEED'),
    'relay_account_ids' => array_values(array_filter(array_map(trim(...), explode(',', (string) env('PROTEUS_RELAY_ACCOUNT_IDS', ''))))),
];

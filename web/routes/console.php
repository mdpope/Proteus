<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('proteus:deliver-push')->everyMinute()->withoutOverlapping();
Artisan::command('proteus:prune-im-attachments', function () {
    \App\Services\InstantMessageAttachments::prune();
})->purpose('Remove expired encrypted file content and abandoned Instant Message uploads');
Schedule::command('proteus:prune-im-attachments')->hourly()->withoutOverlapping();

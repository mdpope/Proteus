<?php

use App\Http\Controllers\InstantMessageAttachmentController;
use Illuminate\Support\Facades\Route;

Route::prefix('conversations/{conversation}/attachments/{attachment}')->whereUuid('conversation')->whereUuid('attachment')->controller(InstantMessageAttachmentController::class)->group(function () {
    Route::put('/', 'stage');
    Route::put('/parts/{index}', 'writePart')->whereNumber('index');
    Route::get('/parts/{index}', 'readPart')->whereNumber('index');
    Route::put('/scratch', 'editScratch');
});

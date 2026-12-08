<?php

use App\Http\Controllers\AppApiController;
use App\Http\Controllers\DesktopReleaseController;
use App\Http\Controllers\InstantMessageController;
use App\Http\Controllers\RemoteDesktopController;
use Illuminate\Support\Facades\Route;

Route::prefix('remote-desktop')->controller(RemoteDesktopController::class)->group(function () {
    Route::get('/', 'index');
    Route::post('/devices', 'enroll')->middleware('throttle:20,1');
    Route::put('/devices/{device}/sharing', 'share')->whereUuid('device');
    Route::get('/devices/{device}/grants', 'grants')->whereUuid('device');
    Route::post('/devices/{device}/invitations', 'invite')->whereUuid('device')->middleware('throttle:15,1');
    Route::put('/invitations/{invitation}', 'answer')->whereUuid('invitation');
    Route::delete('/devices/{device}/grants/{grant}', 'revoke')->whereUuid(['device', 'grant']);
    Route::post('/devices/{device}/agent', 'agent')->whereUuid('device')->middleware('throttle:10,1');
    Route::post('/devices/{device}/sessions', 'connect')->whereUuid('device')->middleware('throttle:60,1,remote-desktop-connect:');
    Route::delete('/sessions/{session}', 'disconnect')->whereUuid('session');
});

Route::prefix('im')->controller(InstantMessageController::class)->group(function () {
    require __DIR__.'/im-attachments.php';
    Route::get('/settings', 'settings');
    Route::put('/settings', 'updateSettings');
    Route::put('/presence', 'updatePresence');
    Route::get('/friends', 'friends');
    Route::get('/invitations', 'invitations');
    Route::get('/events', 'events');
    Route::get('/relay-ticket', 'relayTicket');
    Route::get('/operations/{operation}', 'operation')->whereUuid('operation');
    Route::post('/friends', 'inviteFriend');
    Route::post('/friends/{friendship}/accept', 'acceptFriend')->whereNumber('friendship');
    Route::post('/friends/{friendship}/decline', 'declineFriend')->whereNumber('friendship');
    Route::post('/friends/withdraw', 'withdrawFriend');
    Route::post('/friends/{friendship}/remove', 'removeFriend')->whereNumber('friendship');
    Route::post('/friends/{friendship}/block', 'blockFriend')->whereNumber('friendship');
    Route::post('/friends/{friendship}/unblock', 'unblockFriend')->whereNumber('friendship');
    Route::get('/conversations', 'conversations');
    Route::post('/conversations', 'createConversation');
    Route::post('/conversations/{conversation}/accept', 'acceptConversation')->whereUuid('conversation');
    Route::post('/conversations/{conversation}/invite', 'inviteConversation')->whereUuid('conversation');
    Route::post('/conversations/{conversation}/members/{accountId}/remove', 'removeMember')->whereUuid('conversation')->where('accountId', '[a-f0-9]{64}');
    Route::post('/conversations/{conversation}/leave', 'leaveConversation')->whereUuid('conversation');
    Route::post('/conversations/{conversation}/read', 'markRead')->whereUuid('conversation');
    Route::get('/conversations/{conversation}/messages', 'messages')->whereUuid('conversation');
    Route::post('/conversations/{conversation}/messages', 'send')->whereUuid('conversation');
});

Route::get('/releases', [DesktopReleaseController::class, 'index']);
Route::get('/releases/{id}/{kind}', [DesktopReleaseController::class, 'download'])->where('id', '[A-Za-z0-9][A-Za-z0-9._-]{0,159}')->whereIn('kind', ['artifact', 'installer', 'manifest'])->middleware('throttle:20,1');

Route::get('/', [AppApiController::class, 'index']);
Route::put('/preferences', [AppApiController::class, 'preferences']);
Route::get('/security-cameras', [AppApiController::class, 'securityCameras']);
Route::put('/security-cameras', [AppApiController::class, 'saveSecurityCameras']);
Route::get('/{kind}', [AppApiController::class, 'list'])->whereIn('kind', ['browser-profiles', 'team-lists', 'links', 'history', 'notifications', 'logs']);
Route::post('/{kind}', [AppApiController::class, 'store'])->whereIn('kind', ['browser-profiles', 'team-lists', 'links', 'history', 'notifications', 'logs']);
Route::put('/{kind}/{id}', [AppApiController::class, 'store'])->whereIn('kind', ['browser-profiles', 'team-lists', 'links'])->whereUuid('id');
Route::patch('/notifications/{id}', [AppApiController::class, 'read'])->whereUuid('id');
Route::delete('/{kind}/{id}', [AppApiController::class, 'destroy'])->whereIn('kind', ['browser-profiles', 'team-lists', 'links', 'history', 'notifications', 'push-subscriptions'])->whereUuid('id');
Route::post('/push-subscriptions', [AppApiController::class, 'subscribe']);

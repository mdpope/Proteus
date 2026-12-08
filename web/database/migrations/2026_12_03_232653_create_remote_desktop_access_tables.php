<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('remote_desktop_devices', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->uuid('installation_id');
            $table->char('installation_key_hash', 64);
            $table->string('name', 120);
            $table->string('platform', 16);
            $table->string('sharing_mode', 16)->default('off');
            $table->unsignedInteger('revision')->default(1);
            $table->timestamps();
            $table->unique(['owner_id', 'installation_id']);
        });

        Schema::create('remote_desktop_grants', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('device_id')->constrained('remote_desktop_devices')->cascadeOnDelete();
            $table->foreignId('viewer_id')->constrained('users')->cascadeOnDelete();
            $table->string('permission', 16);
            $table->string('status', 16);
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();
            $table->unique(['device_id', 'viewer_id']);
            $table->index(['viewer_id', 'status']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('remote_desktop_grants');
        Schema::dropIfExists('remote_desktop_devices');
    }
};

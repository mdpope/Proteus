<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('im_settings', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $table->boolean('enabled')->default(false);
            $table->string('availability', 16)->default('automatic');
        });
        Schema::create('im_presence', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('device_id');
            $table->boolean('active');
            $table->timestamp('expires_at');
            $table->primary(['user_id', 'device_id']);
        });
        Schema::create('im_friendships', function (Blueprint $table) {
            $table->id();
            $table->foreignId('first_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('second_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('inviter_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('blocked_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('status', 16);
            $table->unique(['first_user_id', 'second_user_id']);
        });
        Schema::create('im_conversations', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('type', 10);
            $table->foreignId('creator_id')->constrained('users')->cascadeOnDelete();
            $table->string('identity')->nullable()->unique();
            $table->text('title')->nullable();
            $table->text('request_spec')->nullable();
            $table->timestamp('created_at');
        });
        Schema::create('im_members', function (Blueprint $table) {
            $table->uuid('conversation_id');
            $table->foreign('conversation_id')->references('id')->on('im_conversations')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('status', 12);
            $table->uuid('invite_id')->nullable();
            $table->unsignedBigInteger('after_sequence')->default(0);
            $table->primary(['conversation_id', 'user_id']);
        });
        Schema::create('im_messages', function (Blueprint $table) {
            $table->bigIncrements('sequence');
            $table->uuid('id')->unique();
            $table->uuid('conversation_id');
            $table->foreign('conversation_id')->references('id')->on('im_conversations')->cascadeOnDelete();
            $table->foreignId('sender_id')->constrained('users')->cascadeOnDelete();
            $table->uuid('parent_id')->nullable();
            $table->uuid('source_device_id')->nullable();
            $table->text('body');
            $table->text('gif_id')->nullable();
            $table->timestamp('created_at');
            $table->index(['conversation_id', 'sequence']);
        });
        Schema::create('im_events', function (Blueprint $table) {
            $table->bigIncrements('sequence');
            $table->foreignId('recipient_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('actor_id')->constrained('users')->cascadeOnDelete();
            $table->uuid('source_device_id')->nullable();
            $table->uuid('conversation_id');
            $table->foreign('conversation_id')->references('id')->on('im_conversations')->cascadeOnDelete();
            $table->uuid('message_id');
            $table->uuid('event_id');
            $table->string('kind', 16);
            $table->uuid('parent_id')->nullable();
            $table->timestamp('created_at');
            $table->index(['recipient_id', 'sequence']);
            $table->unique(['recipient_id', 'event_id']);
        });
        Schema::create('im_operations', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('operation_id');
            $table->string('action', 32);
            $table->uuid('conversation_id');
            $table->string('argument', 64)->nullable();
            $table->primary(['user_id', 'operation_id']);
        });
        Schema::create('im_read_states', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->uuid('conversation_id');
            $table->foreign('conversation_id')->references('id')->on('im_conversations')->cascadeOnDelete();
            $table->unsignedBigInteger('sequence')->default(0);
            $table->primary(['user_id', 'conversation_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('im_read_states');
        Schema::dropIfExists('im_operations');
        Schema::dropIfExists('im_events');
        Schema::dropIfExists('im_messages');
        Schema::dropIfExists('im_members');
        Schema::dropIfExists('im_conversations');
        Schema::dropIfExists('im_friendships');
        Schema::dropIfExists('im_presence');
        Schema::dropIfExists('im_settings');
    }
};

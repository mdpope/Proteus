<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('im_attachments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('author_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUuid('conversation_id')->constrained('im_conversations')->cascadeOnDelete();
            $table->foreignUuid('message_id')->nullable()->constrained('im_messages', 'id')->cascadeOnDelete();
            $table->unsignedTinyInteger('position')->nullable();
            $table->string('kind', 12);
            $table->text('metadata');
            $table->unsignedInteger('size');
            $table->unsignedSmallInteger('parts');
            $table->unsignedInteger('revision')->default(1);
            $table->timestamp('created_at');
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamp('purged_at')->nullable();
            $table->index(['author_id', 'message_id', 'created_at']);
        });
        Schema::create('im_relay_attachment_parts', function (Blueprint $table) {
            $table->foreignUuid('attachment_id')->constrained('im_attachments')->cascadeOnDelete();
            $table->unsignedSmallInteger('part_index');
            $table->mediumText('envelope');
            $table->primary(['attachment_id', 'part_index']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('im_relay_attachment_parts');
        Schema::dropIfExists('im_attachments');
    }
};

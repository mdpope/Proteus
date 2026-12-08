<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\DB;
use Laravel\Fortify\TwoFactorAuthenticatable;
use Laravel\Passkeys\Contracts\PasskeyUser;
use Laravel\Passkeys\PasskeyAuthenticatable;
use Laravel\Passport\Contracts\OAuthenticatable;
use Laravel\Passport\HasApiTokens;

class User extends Authenticatable implements OAuthenticatable, PasskeyUser
{
    use HasApiTokens, HasFactory, Notifiable, PasskeyAuthenticatable, TwoFactorAuthenticatable;

    protected $fillable = ['name', 'given_name', 'family_name', 'email', 'password'];

    public const OPTIONAL_NAME_RULES = [
        'given_name' => ['sometimes', 'nullable', 'string', 'max:120'],
        'family_name' => ['sometimes', 'nullable', 'string', 'max:120'],
    ];

    protected $hidden = ['password', 'remember_token', 'two_factor_secret', 'two_factor_recovery_codes', 'setup_token_hash'];

    public function instantMessagesEnabled(): bool
    {
        return config('services.instant_messages.enabled')
            && DB::table('im_settings')->where('user_id', $this->id)->where('enabled', true)->exists();
    }

    protected function casts(): array
    {
        return ['email_verified_at' => 'datetime', 'password' => 'hashed', 'two_factor_confirmed_at' => 'datetime', 'setup_expires_at' => 'datetime'];
    }
}

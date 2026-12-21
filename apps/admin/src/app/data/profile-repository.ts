import { inject, Injectable } from '@angular/core';
import { API_CLIENT } from '@platform/ui';
import type { MeDto, PasswordEmailResultDto } from '@platform/shared';

/** «Mi perfil»: the staff user's own celular (PLAN D104); the call invalidates «me», so the session shows it. */
@Injectable({ providedIn: 'root' })
export class ProfileRepository {
  private readonly api = inject(API_CLIENT);

  update(phone: string | null): Promise<MeDto> {
    return this.api.put('/v1/me/profile', { phone });
  }

  /** PLAN D141: an Administrador's opt-in to the unanswered-comments digest (the phone is sent back unchanged). */
  setUnansweredCommentsDigest(phone: string | null, on: boolean): Promise<MeDto> {
    return this.api.put('/v1/me/profile', { phone, unansweredCommentsDigest: on });
  }

  /** PLAN D138: emails the «Define tu contraseña» link to the signed-in user; answers where it went. */
  async passwordEmail(): Promise<string> {
    return (await this.api.post<PasswordEmailResultDto>('/v1/me/password-email', {})).email;
  }
}

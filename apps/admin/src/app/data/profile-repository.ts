import { inject, Injectable } from '@angular/core';
import { API_CLIENT } from '@platform/ui';
import type { MeDto } from '@platform/shared';

/** «Mi perfil»: the staff user's own celular (PLAN D104); the call invalidates «me», so the session shows it. */
@Injectable({ providedIn: 'root' })
export class ProfileRepository {
  private readonly api = inject(API_CLIENT);

  update(phone: string | null): Promise<MeDto> {
    return this.api.put('/v1/me/profile', { phone });
  }
}

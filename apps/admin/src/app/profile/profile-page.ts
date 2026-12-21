import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { apiMessage } from '@platform/api-client';
import { Session, ThemePicker } from '@platform/ui';
import { ProfileRepository } from '../data/profile-repository';

const ROLE_LABELS = { administrator: 'Administrador', recruiter: 'Reclutador', client: 'Cliente', candidate: 'Candidato' } as const;

/** «Mi perfil» of staff: who is signed in, their celular (PLAN D104), the theme of this device and the two-step verification. */
@Component({
  selector: 'app-profile-page',
  imports: [RouterLink, ReactiveFormsModule, MatButton, MatIcon, MatFormField, MatLabel, MatHint, MatError, MatInput, MatSlideToggle, ThemePicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .security-actions {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
    }
    .phone {
      display: flex;
      gap: 12px;
      align-items: flex-start;
      flex-wrap: wrap;
    }
    .section {
      display: flex;
      flex-direction: column;
      gap: 12px;
      max-width: 640px;
      margin-bottom: 16px;
      padding: 16px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 12px;
      h2 {
        margin: 0;
        font: var(--mat-sys-title-medium);
      }
      p {
        margin: 0;
      }
    }
    dl {
      display: grid;
      grid-template-columns: 120px 1fr;
      gap: 8px 16px;
      margin: 0;
    }
    dt {
      color: var(--mat-sys-on-surface-variant);
    }
    dd {
      margin: 0;
    }
  `,
  template: `
    <div class="page">
      <header class="page-header"><h1>Mi perfil</h1></header>
      @if (me(); as m) {
        <section class="section">
          <h2>Cuenta</h2>
          <dl>
            <dt>Nombre</dt>
            <dd>{{ m.displayName }}</dd>
            <dt>Correo</dt>
            <dd>{{ m.email }}</dd>
            <dt>Rol</dt>
            <dd>{{ role() }}</dd>
          </dl>
        </section>
        <section class="section">
          <h2>Contacto</h2>
          <p class="muted">Tus clientes y candidatos ven este celular para comunicarse contigo.</p>
          <form class="phone" (ngSubmit)="savePhone()">
            <mat-form-field>
              <mat-label>Celular</mat-label>
              <input matInput [formControl]="phone" inputmode="tel" autocomplete="tel" maxlength="10" />
              <mat-hint>10 dígitos</mat-hint>
              <mat-error>Escribe 10 dígitos, sin espacios ni guiones.</mat-error>
            </mat-form-field>
            <button matButton="filled" type="submit" [disabled]="busy()">Guardar</button>
          </form>
        </section>
        @if (m.role === 'administrator') {
          <!-- PLAN D141 (audit A-10): opt-in; the bell's daily digest then lists the client comments nobody answered. -->
          <section class="section">
            <h2>Avisos</h2>
            <mat-slide-toggle [checked]="!!m.unansweredCommentsDigest" [disabled]="busy()" (change)="setDigest($event.checked)">
              Resumen diario de comentarios del cliente sin responder
            </mat-slide-toggle>
            <p class="muted">Una vez al día, en tus avisos y por correo, las vacantes cuyo último comentario del cliente no tiene respuesta.</p>
          </section>
        }
      }
      <section class="section">
        <h2>Apariencia</h2>
        <p class="muted">Automático sigue el tema de tu dispositivo.</p>
        <ui-theme-picker />
      </section>
      <section class="section">
        <h2>Seguridad</h2>
        <p class="muted">Un código de tu app de autenticación además de tu contraseña.</p>
        <div class="security-actions">
          <a matButton="outlined" routerLink="/verificacion">
            <mat-icon fontSet="material-symbols-outlined">shield_lock</mat-icon>
            Verificación en dos pasos
          </a>
          <!-- PLAN D138: a link by email to the platform's own «Define tu contraseña» page (D113). -->
          <button matButton="outlined" type="button" [disabled]="sending()" (click)="changePassword()">
            <mat-icon fontSet="material-symbols-outlined">password</mat-icon>
            Cambiar contraseña
          </button>
        </div>
      </section>
    </div>
  `,
})
export class ProfilePage {
  readonly me = inject(Session).me;
  private readonly profile = inject(ProfileRepository);
  private readonly snack = inject(MatSnackBar);
  readonly busy = signal(false);
  readonly phone = new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^\d{10}$/)] });

  constructor() {
    effect(() => {
      const current = this.me()?.phone ?? '';
      if (!this.phone.dirty) this.phone.setValue(current);
    });
  }

  async savePhone(): Promise<void> {
    this.phone.markAsTouched();
    if (this.phone.invalid) return;
    this.busy.set(true);
    try {
      await this.profile.update(this.phone.value.trim() || null);
      this.phone.markAsPristine();
      this.snack.open('Celular guardado', undefined, { duration: 4000 });
    } catch (e) {
      this.snack.open(apiMessage(e, 'No se pudo guardar el celular.'), 'Cerrar', { duration: 8000 });
    } finally {
      this.busy.set(false);
    }
  }
  readonly sending = signal(false);

  async setDigest(on: boolean): Promise<void> {
    this.busy.set(true);
    try {
      await this.profile.setUnansweredCommentsDigest(this.me()?.phone ?? null, on);
      this.snack.open(on ? 'Recibirás el resumen diario.' : 'Ya no recibirás el resumen diario.', undefined, { duration: 4000 });
    } catch (e) {
      this.snack.open(apiMessage(e, 'No se pudo guardar.'), 'Cerrar', { duration: 8000 });
    } finally {
      this.busy.set(false);
    }
  }

  async changePassword(): Promise<void> {
    this.sending.set(true);
    try {
      const to = await this.profile.passwordEmail();
      this.snack.open(`Te enviamos un enlace a ${to} para cambiar tu contraseña.`, undefined, { duration: 6000 });
    } catch (e) {
      this.snack.open(apiMessage(e, 'No se pudo enviar el correo.'), 'Cerrar', { duration: 8000 });
    } finally {
      this.sending.set(false);
    }
  }

  readonly role = computed(() => {
    const m = this.me();
    return m ? ROLE_LABELS[m.role] : '';
  });
}

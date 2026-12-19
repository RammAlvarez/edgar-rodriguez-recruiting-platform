import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardContent, MatCardHeader, MatCardSubtitle, MatCardTitle } from '@angular/material/card';
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { ActivatedRoute, Router } from '@angular/router';
import { SignInError } from '@platform/api-client';
import { BrandLogo, runExclusive } from '@platform/ui';
import { PASSWORD_AUTH } from '../auth-token';

/** At least 8 characters; the provider's minimum is 6, the platform asks for more. */
export const MIN_PASSWORD = 8;

/**
 * «Define tu contraseña» (PLAN D113): the staff invitation's link lands here with the provider's one-time code. The page
 * shows whose account it is, sets the password and signs in, so the invited user never sees the provider's own page.
 */
@Component({
  selector: 'app-set-password',
  imports: [
    BrandLogo,
    ReactiveFormsModule,
    MatCard,
    MatCardHeader,
    MatCardTitle,
    MatCardSubtitle,
    MatCardContent,
    MatFormField,
    MatLabel,
    MatHint,
    MatError,
    MatInput,
    MatButton,
    MatProgressBar,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './sign-in.scss',
  template: `
    <main class="sign-in">
      <mat-card appearance="outlined" class="card">
        @if (busy()) {
          <mat-progress-bar mode="indeterminate" />
        }
        <ui-brand-logo class="logo" />
        <mat-card-header>
          <mat-card-title>Define tu contraseña</mat-card-title>
          @if (email()) {
            <mat-card-subtitle>{{ email() }}</mat-card-subtitle>
          }
        </mat-card-header>
        <mat-card-content>
          @if (email()) {
            <form [formGroup]="form" (ngSubmit)="save()" novalidate>
              <!-- The username field lets the browser's password manager save the pair. -->
              <input type="email" [value]="email()" autocomplete="username" hidden readonly />
              <mat-form-field>
                <mat-label>Contraseña nueva</mat-label>
                <input matInput type="password" formControlName="password" autocomplete="new-password" />
                <mat-hint>Al menos {{ min }} caracteres</mat-hint>
                @if (form.controls.password.hasError('required')) {
                  <mat-error>Escribe una contraseña.</mat-error>
                } @else if (form.controls.password.hasError('minlength')) {
                  <mat-error>La contraseña debe tener al menos {{ min }} caracteres.</mat-error>
                }
              </mat-form-field>
              <mat-form-field>
                <mat-label>Confirma la contraseña</mat-label>
                <input matInput type="password" formControlName="confirm" autocomplete="new-password" />
                @if (form.controls.confirm.hasError('required')) {
                  <mat-error>Vuelve a escribir la contraseña.</mat-error>
                }
              </mat-form-field>
              @if (error()) {
                <p class="message error" role="alert">{{ error() }}</p>
              }
              <div class="actions end">
                <button matButton="filled" type="submit" [disabled]="busy()">Guardar y entrar</button>
              </div>
            </form>
          } @else if (error()) {
            <p class="message error" role="alert">{{ error() }}</p>
            <div class="actions end">
              <button matButton="outlined" type="button" (click)="toSignIn()">Ir a Entrar</button>
            </div>
          }
        </mat-card-content>
      </mat-card>
    </main>
  `,
  styles: `
    .end {
      justify-content: flex-end;
    }
  `,
})
export class SetPassword implements OnInit {
  private readonly auth = inject(PASSWORD_AUTH);
  private readonly router = inject(Router);
  private readonly code = inject(ActivatedRoute).snapshot.queryParamMap.get('codigo') ?? '';
  private readonly location = inject(Location);
  readonly min = MIN_PASSWORD;

  readonly form = inject(FormBuilder).nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(MIN_PASSWORD)]],
    confirm: ['', Validators.required],
  });
  readonly busy = signal(true);
  readonly email = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    // The one-time code leaves the address bar and the history entry as soon as it is read.
    this.location.replaceState('/entrar/contrasena');
    if (!this.code) {
      this.busy.set(false);
      this.error.set('Este enlace no es válido. Pide a quien te invitó que te reenvíe la invitación.');
      return;
    }
    try {
      this.email.set(await this.auth.checkPasswordSetupCode(this.code));
    } catch (e) {
      this.error.set(e instanceof SignInError ? e.message : 'No se pudo abrir el enlace. Inténtalo de nuevo.');
    } finally {
      this.busy.set(false);
    }
  }

  async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const { password, confirm } = this.form.getRawValue();
    if (password !== confirm) {
      this.error.set('Las contraseñas no coinciden.');
      return;
    }
    await runExclusive(
      this.busy,
      async () => {
        await this.auth.setPassword(this.code, password);
        // Whoever was signed in in this browser leaves first: the page signs in the account the link belongs to.
        await this.auth.signOut();
        try {
          await this.auth.signInWithPassword(this.email()!, password);
        } catch {
          // The password is saved and the code is used: entering again is the way forward, not this link.
          await this.router.navigateByUrl('/entrar');
          return;
        }
        await this.router.navigateByUrl('/');
      },
      (e) => this.error.set(e instanceof SignInError ? e.message : 'No se pudo guardar la contraseña. Inténtalo de nuevo.'),
      () => this.error.set(null),
    );
  }

  toSignIn(): void {
    void this.router.navigateByUrl('/entrar');
  }
}

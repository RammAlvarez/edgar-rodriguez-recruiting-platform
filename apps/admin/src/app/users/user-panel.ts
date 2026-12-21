import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { type AbstractControl, FormBuilder, type FormGroupDirective, type NgForm, ReactiveFormsModule, Validators } from '@angular/forms';
import type { ErrorStateMatcher } from '@angular/material/core';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ApiError, apiMessage } from '@platform/api-client';
import { email as emailSchema, mobilePhone, type PermissionModule, type UserRole } from '@platform/shared';
import { applyServerErrors, confirm, errorMessage, runExclusive, zodValidator } from '@platform/ui';
import { Session } from '@platform/ui/session';
import type { ClientOptionDto, UserDto } from '../data/api-types';
import { DEFAULT_ADMIN_GRANTS, GRANTS, ROLE_LABELS } from '../data/labels';
import { MfaRepository } from '../data/mfa-repository';
import { UsersRepository } from '../data/repositories';
import { accessSummary, fromGrants, toGrants } from './grants';
import { askHandover } from './handover-dialog';
import { providePlatformSelect } from '@platform/ui/select-config';

export interface UserPanelData {
  /** null = «Invitar usuario». */
  readonly user: UserDto | null;
  readonly clients: readonly ClientOptionDto[];
  readonly myId: string;
  /** «Invitar reclutador» (Reclutadores): the role is fixed. */
  readonly fixedRole?: UserRole;
}

/** «Invitar usuario» / «Editar usuario»: one side panel with the same fields (ARCHITECTURE §9.12). */
/** An error shows once the field was typed in or the form submitted (not on a mere blur). */
export const TYPED_OR_SUBMITTED: ErrorStateMatcher = {
  isErrorState: (control: AbstractControl | null, form: FormGroupDirective | NgForm | null) =>
    !!control?.invalid && (control.dirty || !!form?.submitted),
};

@Component({
  // «Todos» / «Sin …» options with a null value (kept out of the initial bundle, PLAN D62).
  providers: [providePlatformSelect()],
  selector: 'app-user-panel',
  imports: [
    ReactiveFormsModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormField,
    MatLabel,
    MatError,
    MatHint,
    MatInput,
    MatSelect,
    MatOption,
    MatCheckbox,
    MatSlideToggle,
    MatButton,
    MatIcon,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>
      {{
        editing
          ? 'Editar usuario'
          : data.fixedRole === 'recruiter'
            ? 'Invitar reclutador'
            : 'Invitar usuario'
      }}
    </h2>
    <mat-dialog-content>
      <form class="panel-form" [formGroup]="form" (ngSubmit)="save()" id="user-form" novalidate>
        <mat-form-field>
          <mat-label>Nombre</mat-label>
          <input matInput formControlName="displayName" autocomplete="off" [errorStateMatcher]="typedOrSubmitted" />
          <mat-error>{{ msg('displayName') }}</mat-error>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Correo</mat-label>
          <input
            matInput
            type="email"
            formControlName="email"
            autocomplete="off"
            [errorStateMatcher]="typedOrSubmitted"
            [readonly]="emailLocked"
          />
          @if (emailLocked) {
            <mat-hint>Invitación aceptada · el correo no se puede cambiar</mat-hint>
          }
          <mat-error>{{ msg('email') }}</mat-error>
        </mat-form-field>
        @if (role() !== 'client') {
          <mat-form-field>
            <mat-label>Celular</mat-label>
            <input
              matInput
              formControlName="phone"
              inputmode="tel"
              autocomplete="off"
              maxlength="10"
            />
            <mat-hint>10 dígitos; lo ven sus clientes y candidatos</mat-hint>
            <mat-error>{{ msg('phone') }}</mat-error>
          </mat-form-field>
        }
        <mat-form-field>
          <mat-label>Rol</mat-label>
          <mat-select formControlName="role">
            @for (r of roles; track r.value) {
              <mat-option [value]="r.value">{{ r.label }}</mat-option>
            }
          </mat-select>
          <mat-error>{{ msg('role') }}</mat-error>
        </mat-form-field>
        @if (role() === 'client') {
          <mat-form-field>
            <mat-label>Cliente</mat-label>
            <mat-select formControlName="clientId">
              @for (c of data.clients; track c.id) {
                <mat-option [value]="c.id">{{ c.shortName }}</mat-option>
              }
            </mat-select>
            <mat-error>{{ msg('clientId') }}</mat-error>
          </mat-form-field>
        }
        @if (editing && summary) {
          <p class="access"><strong>Acceso:</strong> {{ summary }}</p>
        }
        @if (editing) {
          <mat-slide-toggle formControlName="isActive">Activo</mat-slide-toggle>
          <mat-slide-toggle formControlName="mfaRequired"
            >Requerir verificación en dos pasos</mat-slide-toggle
          >
          @if (ownAccountRequiresMfa()) {
            <p class="access" role="status">
              Es tu propia cuenta: al guardar, te pediremos activar la verificación en dos pasos de
              inmediato; ten tu app de autenticación a la mano.
            </p>
          }
        }
        @if (role() === 'administrator') {
          <h3 class="section-title">Permisos</h3>
          <div formGroupName="grants" class="checks">
            @for (g of grantOptions; track g.module) {
              <mat-checkbox [formControlName]="g.module">{{ g.label }}</mat-checkbox>
            }
          </div>
          <mat-form-field>
            <mat-label>Solo para el cliente (opcional)</mat-label>
            <mat-select formControlName="onlyClientId">
              <mat-option [value]="null">Todos los clientes</mat-option>
              @for (c of data.clients; track c.id) {
                <mat-option [value]="c.id">{{ c.shortName }}</mat-option>
              }
            </mat-select>
            <mat-hint>{{ scopeHint }}</mat-hint>
            <mat-error>{{ msg('onlyClientId') }}</mat-error>
          </mat-form-field>
          @if (form.controls.grants.errors?.['server']; as m) {
            <p class="form-alert">{{ m }}</p>
          }
        }
        @if (alert()) {
          <p class="form-alert" role="alert">{{ alert() }}</p>
        }
        @if (editing) {
          <div class="secondary-actions">
            @if (!data.user!.acceptedAt) {
              <button
                matButton="outlined"
                type="button"
                (click)="resend()"
                [disabled]="busy() || !data.user!.isActive"
              >
                <mat-icon fontSet="material-symbols-outlined">forward_to_inbox</mat-icon>Reenviar
                invitación
              </button>
            }
            @if (data.user!.id !== data.myId && data.user!.role !== 'client') {
              <button matButton="outlined" type="button" (click)="resetMfa()" [disabled]="busy()">
                Restablecer verificación en dos pasos
              </button>
            }
            @if (data.user!.isActive && data.user!.id !== data.myId) {
              <button
                matButton="outlined"
                class="destructive"
                type="button"
                (click)="deactivate()"
                [disabled]="busy()"
              >
                <mat-icon fontSet="material-symbols-outlined">person_off</mat-icon>Desactivar
                usuario
              </button>
            }
          </div>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" (click)="ref.close()">Cancelar</button>
      <button matButton="filled" type="submit" form="user-form" [disabled]="busy()">
        {{ editing ? 'Guardar' : 'Enviar invitación' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .checks {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    }
    mat-slide-toggle {
      margin: 4px 0 12px;
    }
    .access {
      margin: 0 0 8px;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class UserPanel {
  readonly data = inject<UserPanelData>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<UserPanel>);
  private readonly users = inject(UsersRepository);
  private readonly snack = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);
  private readonly mfa = inject(MfaRepository);
  private readonly session = inject(Session);

  readonly editing = this.data.user !== null;
  /** What the user can reach and over which clients, as saved (the checkboxes below edit it). */
  readonly summary = this.data.user
    ? accessSummary(
        this.data.user,
        (id) => this.data.clients.find((c) => c.id === id)?.shortName ?? '—',
      )
    : null;
  readonly emailLocked = !!this.data.user?.acceptedAt;
  readonly roles = (Object.keys(ROLE_LABELS) as UserRole[]).map((value) => ({
    value,
    label: ROLE_LABELS[value],
  }));
  private readonly initial = fromGrants(this.data.user?.grants ?? []);
  /** Only what the inviter holds (PLAN D67, D108) — plus what the edited user already has, so nothing is hidden from view. */
  private readonly held = new Set((this.session.me()?.grants ?? []).map((g) => g.module));
  readonly grantOptions = GRANTS.filter(
    (g) => this.held.has(g.module) || this.initial.modules.includes(g.module),
  );
  readonly scopeHint = this.initial.mixed
    ? 'Los permisos tenían distintos clientes; al guardar se aplica el cliente elegido.'
    : 'Reclutamiento, Usuarios y Reportes de reclutamiento aplican siempre a todos los clientes.';

  readonly form = inject(FormBuilder).group({
    displayName: [
      this.data.user?.displayName ?? '',
      [Validators.required, Validators.maxLength(120)],
    ],
    email: [this.data.user?.email ?? '', [Validators.required, zodValidator(emailSchema)]],
    role: [
      {
        value: (this.data.user?.role ?? this.data.fixedRole ?? 'recruiter') as UserRole,
        disabled: !!this.data.fixedRole,
      },
      Validators.required,
    ],
    phone: [this.data.user?.phone ?? '', zodValidator(mobilePhone)],
    clientId: [this.data.user?.clientId ?? (null as string | null)],
    isActive: [this.data.user?.isActive ?? true],
    mfaRequired: [this.data.user?.mfaRequired ?? false],
    grants: inject(FormBuilder).group(
      Object.fromEntries(
        GRANTS.map((g) => [
          g.module,
          this.data.user
            ? this.initial.modules.includes(g.module)
            : DEFAULT_ADMIN_GRANTS.includes(g.module) && this.held.has(g.module),
        ]),
      ) as Record<PermissionModule, boolean>,
    ),
    onlyClientId: [this.initial.onlyClientId],
  });

  private readonly mfaRequired = toSignal(this.form.controls.mfaRequired.valueChanges, {
    initialValue: this.form.controls.mfaRequired.value,
  });
  /** Turning it on for yourself sends you to set it up as soon as you save (the API refuses everything else until then). */
  readonly ownAccountRequiresMfa = computed(() => {
    const me = this.session.me();
    const user = this.data.user;
    return (
      !!me &&
      !!user &&
      me.id === user.id &&
      this.mfaRequired() === true &&
      !user.mfaRequired &&
      !me.mfaEnabled
    );
  });
  readonly role = toSignal(this.form.controls.role.valueChanges, {
    initialValue: this.form.controls.role.value,
  });
  readonly busy = signal(false);
  readonly alert = signal<string | null>(null);
  /** UX inspection §2: Nombre and Correo stay quiet until typed in or «Guardar», not when focus moves to «Rol». */
  readonly typedOrSubmitted = TYPED_OR_SUBMITTED;

  msg(field: string): string | null {
    return errorMessage(this.form.get(field));
  }

  async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const role = v.role!;
    const modules = GRANTS.map((g) => g.module).filter((m) => v.grants[m]);
    const grants = role === 'administrator' ? toGrants(modules, v.onlyClientId ?? null) : null;
    const clientId = role === 'client' ? (v.clientId ?? null) : null;
    // On edit an empty field clears the phone (""), while null means «unchanged» to the API (PLAN D104).
    const phone =
      role === 'client' ? null : (v.phone?.trim() ?? '') || (this.data.user ? '' : null);
    await this.run(async () => {
      if (this.data.user) {
        const replacementRecruiterId = await this.replacementFor(this.data.user, v.isActive!, role);
        if (replacementRecruiterId === undefined) return;
        await this.users.update(this.data.user.id, {
          email: v.email!.trim(),
          displayName: v.displayName!.trim(),
          role,
          clientId,
          isActive: v.isActive!,
          mfaRequired: v.mfaRequired!,
          grants,
          phone,
          replacementRecruiterId,
        });
        this.snack.open(
          replacementRecruiterId
            ? 'Usuario desactivado; su trabajo se reasignó'
            : 'Usuario actualizado',
          undefined,
          {
            duration: 4000,
          },
        );
      } else {
        const result = await this.users.invite({
          email: v.email!.trim(),
          displayName: v.displayName!.trim(),
          role,
          clientId,
          grants,
          clientContactId: null,
          phone,
        });
        this.snack.open(
          result.invitationSent
            ? `Invitación enviada a ${result.user.email}`
            : 'Usuario creado; no se pudo enviar el correo',
          undefined,
          { duration: 5000 },
        );
      }
      this.ref.close(true);
    });
  }

  async resend(): Promise<void> {
    await this.run(async () => {
      const r = await this.users.resendInvitation(this.data.user!.id);
      this.snack.open(
        r.invitationSent ? `Invitación reenviada a ${r.user.email}` : 'No se pudo enviar el correo',
        undefined,
        {
          duration: 4000,
        },
      );
    });
  }

  /** A lost phone (PLAN D89): their next sign-in sets it up again if their account requires it. */
  async resetMfa(): Promise<void> {
    const u = this.data.user!;
    const ok = await confirm(this.dialog, {
      title: '¿Restablecer la verificación en dos pasos?',
      body: `${u.displayName} tendrá que volver a activarla con su app al iniciar sesión (si su cuenta la requiere). Sus códigos de recuperación dejan de servir.`,
      confirm: 'Restablecer',
    });
    if (!ok) return;
    await this.run(async () => {
      await this.mfa.reset(u.id);
      this.snack.open('Verificación en dos pasos restablecida', undefined, { duration: 4000 });
    });
  }

  async deactivate(): Promise<void> {
    const u = this.data.user!;
    // A Reclutador with work: the handover dialog is the confirmation (PLAN D122); otherwise the plain one.
    let handover: { readonly replacementRecruiterId: string | null } | undefined;
    if (u.role === 'recruiter') {
      try {
        handover = await askHandover(this.dialog, this.users, u);
      } catch (e) {
        this.alert.set(apiMessage(e, 'Ocurrió un error inesperado.'));
        return;
      }
      if (!handover) return;
    }
    if (!handover?.replacementRecruiterId) {
      const ok = await confirm(this.dialog, {
        title: '¿Desactivar usuario?',
        body: `${u.displayName} ya no podrá entrar a la plataforma. Puedes volver a activarlo después.`,
        confirm: 'Desactivar',
        destructive: true,
      });
      if (!ok) return;
    }
    this.prepared = handover?.replacementRecruiterId ?? null;
    this.form.controls.isActive.setValue(false);
    await this.save();
  }

  /** The replacement chosen in «Desactivar usuario», so «Guardar» does not ask again. */
  private prepared: string | null = null;

  /**
   * PLAN D122: a Reclutador who stops being one (Activo off or another role) and still carries work needs who receives it.
   * `null` = nothing to hand over; `undefined` = the Administrador cancelled.
   */
  private async replacementFor(
    u: UserDto,
    active: boolean,
    role: UserRole,
  ): Promise<string | null | undefined> {
    if (!(u.isActive && u.role === 'recruiter' && (!active || role !== 'recruiter'))) return null;
    if (this.prepared) return this.prepared;
    const handover = await askHandover(this.dialog, this.users, u);
    return handover?.replacementRecruiterId;
  }

  private run(work: () => Promise<void>): Promise<void> {
    return runExclusive(
      this.busy,
      work,
      (e) => {
        if (e instanceof ApiError && e.isValidation) {
          const rest = applyServerErrors(this.form, e);
          this.alert.set(rest[0] ?? (Object.keys(e.fieldErrors).length ? null : e.message));
        } else {
          this.alert.set(apiMessage(e, 'Ocurrió un error inesperado.'));
        }
      },
      () => this.alert.set(null),
    );
  }
}

import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, type MatDialog, MatDialogActions, MatDialogClose, MatDialogContent, MatDialogTitle } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import type { ClientDeactivationImpactDto, DeactivateClientRequest } from '../data/api-types';

type Impact = Pick<
  ClientDeactivationImpactDto,
  'openOpenings' | 'portalUsers' | 'canDeactivatePortalUsers' | 'portalUserCount' | 'payrollGroups' | 'payrollEmployees'
>;

/**
 * The consequences of «Desactivar cliente», one line each (PLAN D152, audit A-17). The portal users are named only for whoever
 * holds Usuarios (otherwise the API sends only how many), and the Nómina side is counted, never changed (review round 1).
 */
export function deactivationLines(i: Impact): string[] {
  const openings = i.openOpenings.length;
  const users = Number(i.portalUserCount);
  const names = i.portalUsers.length ? `: ${i.portalUsers.map((u) => u.displayName).join(', ')}` : '';
  const groups = Number(i.payrollGroups);
  const employees = Number(i.payrollEmployees);
  const lines = [
    'Ya no aparecerá al crear vacantes nuevas.',
    openings
      ? `${openings === 1 ? 'Tiene 1 vacante abierta o en proceso' : `Tiene ${openings} vacantes abiertas o en proceso`}: ${i.openOpenings.map((o) => o.name).join(', ')}. Siguen como están salvo que las pauses.`
      : 'No tiene vacantes abiertas ni en proceso.',
    users
      ? `${users === 1 ? '1 usuario del portal sigue activo' : `${users} usuarios del portal siguen activos`}${names}. Pueden seguir entrando al portal, pero ya no recibirán el resumen diario.`
      : 'No tiene usuarios activos en el portal.',
  ];
  if (groups || employees)
    lines.push(
      `En Nómina tiene ${groups === 1 ? '1 grupo activo' : `${groups} grupos activos`} con ${employees === 1 ? '1 empleado' : `${employees} empleados`}; no cambian.`,
    );
  return lines;
}

/** The toast after deactivating. */
export function deactivatedToast(paused: number, users: number): string {
  const parts = ['Cliente desactivado.'];
  if (paused) parts.push(paused === 1 ? 'Se pausó 1 vacante.' : `Se pausaron ${paused} vacantes.`);
  if (users) parts.push(users === 1 ? 'Se desactivó 1 usuario del portal.' : `Se desactivaron ${users} usuarios del portal.`);
  return parts.join(' ');
}

/** «¿Desactivar a …?»: the consequences and the two optional actions, both off by default. */
@Component({
  selector: 'app-deactivate-client-dialog',
  imports: [FormsModule, MatDialogTitle, MatDialogContent, MatDialogActions, MatDialogClose, MatButton, MatCheckbox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>¿Desactivar a {{ data.name }}?</h2>
    <mat-dialog-content>
      <ul class="lines">
        @for (l of lines; track $index) {
          <li>{{ l }}</li>
        }
      </ul>
      @if (data.impact.openOpenings.length) {
        <mat-checkbox [ngModel]="pause()" (ngModelChange)="pause.set($event)">
          Pausar sus vacantes abiertas (motivo «Cliente inactivo»; el equipo recibe aviso, los candidatos no)
        </mat-checkbox>
      }
      @if (+data.impact.portalUserCount) {
        <mat-checkbox [ngModel]="users()" (ngModelChange)="users.set($event)" [disabled]="!data.impact.canDeactivatePortalUsers">
          Desactivar a sus usuarios del portal
        </mat-checkbox>
        @if (!data.impact.canDeactivatePortalUsers) {
          <p class="muted hint">Requiere el permiso de Usuarios.</p>
        }
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" [mat-dialog-close]="null">Cancelar</button>
      <button matButton="filled" type="button" class="destructive"
              [mat-dialog-close]="{ pauseOpenings: pause(), deactivatePortalUsers: users() }">Desactivar</button>
    </mat-dialog-actions>
  `,
  styles: `
    .lines {
      margin: 0 0 12px;
      padding-left: 20px;
    }
    mat-checkbox {
      display: block;
    }
    .hint {
      margin: 0 0 0 40px;
    }
  `,
})
export class DeactivateClientDialog {
  readonly data = inject<{ name: string; impact: Impact }>(MAT_DIALOG_DATA);
  readonly lines = deactivationLines(this.data.impact);
  readonly pause = signal(false);
  readonly users = signal(false);
}

/** Opens the dialog; null when cancelled. */
export function confirmDeactivation(dialog: MatDialog, name: string, impact: Impact): Promise<DeactivateClientRequest | null> {
  return firstValueFrom(
    dialog.open<DeactivateClientDialog, unknown, DeactivateClientRequest | null>(DeactivateClientDialog, { data: { name, impact }, width: '520px' }).afterClosed(),
  ).then((r) => r ?? null);
}

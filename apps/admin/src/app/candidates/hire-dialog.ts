import { errorMessage } from '@platform/ui';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, type MatDialog, MatDialogActions, MatDialogContent, MatDialogRef, MatDialogTitle } from '@angular/material/dialog';
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import type { OtherApplicationDto } from '../data/api-types';
import { DATE_PICKER, provideDateKeyPicker } from '@platform/ui/date-picker';

export interface HireData {
  readonly name: string;
  readonly body: string;
  /** The person's other open applications (PLAN D148): the dialog offers to close them, never by itself. */
  readonly others: readonly OtherApplicationDto[];
  /** The fecha de captura: the start date cannot be earlier (the API's rule). */
  readonly capturedAt?: string;
}

export interface HireChoice {
  readonly hiredAt: string;
  readonly closeOthers: boolean;
}

/** «lunes 11 de enero de 2027» for a yyyy-MM-dd, so the chosen day is read back in words (audit A-12). */
export function dateInWords(key: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return '';
  return new Date(`${key}T12:00:00Z`).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/**
 * «Contratar a …» (SPEC §4.3): the fecha de ingreso, empty and required — never a default (PLAN D150, audit A-12) — and, when the
 * person is in process elsewhere, the offer to close those applications as Descartado «Contratado en otra vacante» (PLAN D148).
 * Their recruiters hear of the hire either way.
 */
@Component({
  providers: [provideDateKeyPicker()],
  selector: 'app-hire-dialog',
  imports: [...DATE_PICKER, ReactiveFormsModule, MatDialogTitle, MatDialogContent, MatDialogActions, MatFormField, MatLabel, MatHint, MatError, MatInput, MatCheckbox, MatButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Contratar a {{ data.name }}</h2>
    <mat-dialog-content>
      <p>{{ data.body }}</p>
      <form [formGroup]="form" (ngSubmit)="ok()" id="hire-form" novalidate>
        <mat-form-field class="field">
          <mat-label>Fecha de ingreso</mat-label>
          <input matInput [matDatepicker]="hiredPicker" placeholder="dd/mm/aaaa" autocomplete="off" formControlName="hiredAt" [min]="data.capturedAt ?? null" cdkFocusInitial />
          <mat-datepicker-toggle matIconSuffix [for]="hiredPicker" />
          <mat-datepicker #hiredPicker />
          @if (words()) {
            <mat-hint>{{ words() }}</mat-hint>
          }
          <mat-error>{{ dateError() }}</mat-error>
        </mat-form-field>
        @if (data.others.length) {
          <div class="others">
            <p>También está en proceso en:</p>
            <ul>
              @for (o of data.others; track $index) {
                <li>{{ o.openingName ?? 'Otra vacante' }}{{ o.recruiterName ? ' · ' + o.recruiterName : '' }}</li>
              }
            </ul>
            <mat-checkbox formControlName="closeOthers">
              {{ data.others.length === 1 ? 'Cerrar esa postulación' : 'Cerrar esas postulaciones' }} (Descartado · Contratado en otra vacante)
            </mat-checkbox>
            <p class="muted">{{ data.others.length === 1 ? 'Su reclutador recibe' : 'Sus reclutadores reciben' }} un aviso en la campana en cualquier caso.</p>
          </div>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" (click)="ref.close(null)">Cancelar</button>
      <button matButton="filled" type="submit" form="hire-form">Marcar como contratado</button>
    </mat-dialog-actions>
  `,
  styles: `
    .field {
      width: 100%;
    }
    .others {
      margin-top: 8px;
      p {
        margin: 0 0 4px;
      }
      ul {
        margin: 0 0 8px;
        padding-left: 20px;
      }
      .muted {
        font: var(--mat-sys-body-small);
      }
    }
  `,
})
export class HireDialog {
  readonly data = inject<HireData>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<HireDialog, HireChoice | null>);
  readonly form = new FormGroup({
    hiredAt: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    closeOthers: new FormControl(false, { nonNullable: true }),
  });
  private readonly date = toSignal(this.form.controls.hiredAt.valueChanges, { initialValue: '' });
  readonly words = computed(() => dateInWords(this.date()));

  dateError(): string | null {
    const c = this.form.controls.hiredAt;
    if (c.hasError('matDatepickerParse')) return errorMessage(c);
    if (c.hasError('required')) return 'Indica la fecha de ingreso.';
    if (c.hasError('beforeCapture') || c.hasError('matDatepickerMin')) return 'La fecha de ingreso no puede ser anterior a la fecha de captura.';
    return null;
  }

  ok(): void {
    const c = this.form.controls.hiredAt;
    c.markAsTouched();
    if (c.invalid) return;
    if (this.data.capturedAt && c.value < this.data.capturedAt) {
      c.setErrors({ beforeCapture: true });
      return;
    }
    this.ref.close({ hiredAt: c.value, closeOthers: this.data.others.length > 0 && this.form.controls.closeOthers.value });
  }
}

/** Resolves to the start date and the choice about the other applications, or null when cancelled. */
export function hire(dialog: MatDialog, data: HireData): Promise<HireChoice | null> {
  return new Promise((resolve) =>
    dialog
      .open<HireDialog, HireData, HireChoice | null>(HireDialog, { data, width: 'min(480px, 100vw)' })
      .afterClosed()
      .subscribe((r) => resolve(r ?? null)),
  );
}

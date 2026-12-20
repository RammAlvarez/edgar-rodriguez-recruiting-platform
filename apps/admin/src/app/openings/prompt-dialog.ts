import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MAT_DIALOG_DATA, type MatDialog, MatDialogActions, MatDialogContent, MatDialogRef, MatDialogTitle } from '@angular/material/dialog';
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { errorMessage } from '@platform/ui';

export interface PromptData {
  readonly title: string;
  readonly body?: string;
  readonly label: string;
  readonly confirm: string;
  /** `date` asks for a yyyy-MM-dd (fecha de ingreso); `text` for a required reason. */
  readonly kind: 'text' | 'date';
  readonly initial?: string;
  readonly destructive?: boolean;
  /** The API's limit for this value (500 for motivos; 300 for a document's rejection). */
  readonly maxLength?: number;
  /** A line under the field, e.g. who will read the motivo. */
  readonly hint?: string;
}

/** One required value before an action: the motivo of Pausar / Cancelar / No apto / Descartado, or the fecha de ingreso. */
@Component({
  selector: 'app-prompt-dialog',
  imports: [ReactiveFormsModule, MatDialogTitle, MatDialogContent, MatDialogActions, MatFormField, MatLabel, MatError, MatHint, MatInput, MatButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      @if (data.body) {
        <p>{{ data.body }}</p>
      }
      <form [formGroup]="form" (ngSubmit)="ok()" id="prompt-form" novalidate>
        <mat-form-field class="field">
          <mat-label>{{ data.label }}</mat-label>
          @if (data.kind === 'date') {
            <input matInput type="date" [formControl]="value" />
          } @else {
            <textarea matInput [formControl]="value" rows="2" cdkFocusInitial></textarea>
          }
          @if (data.hint) {
            <mat-hint>{{ data.hint }}</mat-hint>
          }
          <mat-error>{{ error() }}</mat-error>
        </mat-form-field>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" (click)="ref.close(null)">Cancelar</button>
      <button matButton="filled" type="submit" form="prompt-form" [class.destructive]="data.destructive">{{ data.confirm }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    .field {
      width: 100%;
    }
  `,
})
export class PromptDialog {
  readonly data = inject<PromptData>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<PromptDialog, string | null>);
  readonly value = new FormControl(this.data.initial ?? '', { nonNullable: true, validators: [Validators.required, Validators.maxLength(this.data.maxLength ?? 500)] });
  /** The group gives the <form> its FormGroupDirective: without one, ngSubmit never fires and the browser submits the page. */
  readonly form = new FormGroup({ value: this.value });

  error(): string | null {
    return errorMessage(this.value);
  }

  ok(): void {
    this.value.markAsTouched();
    if (this.value.value.trim() === '') {
      this.value.setErrors({ required: true });
      return;
    }
    // The 500-character limit too: a longer motivo used to close the dialog and come back as a bare toast (D-025).
    if (this.value.invalid) return;
    this.ref.close(this.value.value.trim());
  }
}

/** Resolves to the typed value, or null when cancelled. */
export function prompt(dialog: MatDialog, data: PromptData): Promise<string | null> {
  return new Promise((resolve) =>
    dialog
      .open<PromptDialog, PromptData, string | null>(PromptDialog, { data, width: 'min(440px, 100vw)' })
      .afterClosed()
      .subscribe((r) => resolve(r ?? null)),
  );
}

export interface ChoiceData<T extends string> {
  readonly title: string;
  readonly body?: string;
  /** The choices, first the most likely; each a button. «Ahora no» closes with null. */
  readonly choices: readonly { readonly value: T; readonly label: string; readonly destructive?: boolean }[];
  readonly dismiss?: string;
}

/** A question with a few answers (PLAN D142: what to do after an interview's result). */
@Component({
  selector: 'app-choice-dialog',
  imports: [MatDialogTitle, MatDialogContent, MatDialogActions, MatButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    @if (data.body) {
      <mat-dialog-content><p>{{ data.body }}</p></mat-dialog-content>
    }
    <mat-dialog-actions align="end">
      <button matButton type="button" (click)="ref.close(null)">{{ data.dismiss ?? 'Ahora no' }}</button>
      @for (c of data.choices; track c.value; let first = $first) {
        <button [matButton]="first ? 'filled' : 'outlined'" type="button" [class.destructive]="c.destructive" (click)="ref.close(c.value)"
                [attr.cdkFocusInitial]="first ? '' : null">
          {{ c.label }}
        </button>
      }
    </mat-dialog-actions>
  `,
})
export class ChoiceDialog {
  readonly data = inject<ChoiceData<string>>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<ChoiceDialog, string | null>);
}

/** Resolves to the chosen value, or null when dismissed. */
export function choose<T extends string>(dialog: MatDialog, data: ChoiceData<T>): Promise<T | null> {
  return new Promise((resolve) =>
    dialog
      .open<ChoiceDialog, ChoiceData<T>, string | null>(ChoiceDialog, { data, width: 'min(480px, 100vw)' })
      .afterClosed()
      .subscribe((r) => resolve((r as T | null | undefined) ?? null)),
  );
}

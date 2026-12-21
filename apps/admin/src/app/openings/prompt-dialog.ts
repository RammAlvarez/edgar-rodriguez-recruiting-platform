import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MAT_DIALOG_DATA, type MatDialog, MatDialogActions, MatDialogContent, MatDialogRef, MatDialogTitle } from '@angular/material/dialog';
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { errorMessage } from '@platform/ui';
import { DATE_PICKER, provideDateKeyPicker } from '@platform/ui/date-picker';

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
  /** May be left empty (it clears the value): «Resumen para el cliente» (PLAN D154). */
  readonly optional?: boolean;
  /** Lines of the text box; 2 by default. */
  readonly rows?: number;
  /** UX inspection R21 (PLAN D155): the document being validated, shown beside the date (a signed URL of our storage). */
  readonly preview?: string | null;
  /** UX inspection R21: «Solo trae el año» fills the date with 31/12 of that year (an INE prints only the year). */
  readonly yearShortcut?: boolean;
}

/** «2031» → «2031-12-31»; null for anything that is not a four-digit year. */
export function endOfYear(text: string): string | null {
  const y = text.trim();
  return /^(19|20)\d{2}$/.test(y) ? `${y}-12-31` : null;
}

/** One required value before an action: the motivo of Pausar / Cancelar / No apto / Descartado, or the fecha de ingreso. */
@Component({
  providers: [provideDateKeyPicker()],
  selector: 'app-prompt-dialog',
  imports: [...DATE_PICKER, ReactiveFormsModule, MatDialogTitle, MatDialogContent, MatDialogActions, MatFormField, MatLabel, MatError, MatHint, MatInput, MatButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content [class.with-preview]="!!previewUrl">
      @if (previewUrl) {
        <iframe class="preview" [src]="previewUrl" title="Documento"></iframe>
      }
      <div>
      @if (data.body) {
        <p>{{ data.body }}</p>
      }
      <form [formGroup]="form" (ngSubmit)="ok()" id="prompt-form" novalidate>
        <mat-form-field class="field">
          <mat-label>{{ data.label }}</mat-label>
          @if (data.kind === 'date') {
            <input matInput [matDatepicker]="promptPicker" placeholder="dd/mm/aaaa" autocomplete="off" [formControl]="value" min="1900-01-01" max="2099-12-31" />
          } @else {
            <textarea matInput [formControl]="value" [rows]="data.rows ?? 2" cdkFocusInitial></textarea>
          }
          @if (data.kind === 'date') {
            <mat-datepicker-toggle matIconSuffix [for]="promptPicker" />
          }
          <mat-datepicker #promptPicker />
          @if (data.hint) {
            <mat-hint>{{ data.hint }}</mat-hint>
          }
          <mat-error>{{ error() }}</mat-error>
        </mat-form-field>
        @if (data.yearShortcut) {
          <mat-form-field class="field">
            <mat-label>¿Solo trae el año?</mat-label>
            <input matInput inputmode="numeric" maxlength="4" [formControl]="year" (input)="useYear()" autocomplete="off" />
            <mat-hint>Escribe el año y se usará el 31/12 de ese año</mat-hint>
          </mat-form-field>
        }
      </form>
      </div>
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
    .with-preview {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(240px, 2fr);
      gap: 16px;
      align-items: start;
    }
    .preview {
      width: 100%;
      height: min(60vh, 520px);
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 8px;
    }
    @media (max-width: 700px) {
      .with-preview {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class PromptDialog {
  readonly data = inject<PromptData>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<PromptDialog, string | null>);
  readonly value = new FormControl(this.data.initial ?? '', { nonNullable: true, validators: [
    ...(this.data.optional ? [] : [Validators.required]),
    Validators.maxLength(this.data.maxLength ?? 500),
  ] });
  /** The group gives the <form> its FormGroupDirective: without one, ngSubmit never fires and the browser submits the page. */
  readonly form = new FormGroup({ value: this.value });
  readonly year = new FormControl('', { nonNullable: true });
  /** Bound to the iframe: the URL comes from our own API (`/v1/documents/{id}/url`), never from the user. */
  readonly previewUrl: SafeResourceUrl | null = this.data.preview
    ? inject(DomSanitizer).bypassSecurityTrustResourceUrl(this.data.preview)
    : null;

  useYear(): void {
    const date = endOfYear(this.year.value);
    if (date) {
      this.value.setValue(date);
      this.value.markAsDirty();
    }
  }

  error(): string | null {
    return errorMessage(this.value);
  }

  ok(): void {
    this.value.markAsTouched();
    if ((this.value.value ?? '').trim() === '' && !this.data.optional) {
      if (this.value.hasError('matDatepickerParse')) return;
      this.value.setErrors({ required: true });
      return;
    }
    // The 500-character limit too: a longer motivo used to close the dialog and come back as a bare toast (D-025).
    if (this.value.invalid) return;
    this.ref.close((this.value.value ?? '').trim());
  }
}

/** Resolves to the typed value, or null when cancelled. */
export function prompt(dialog: MatDialog, data: PromptData): Promise<string | null> {
  return new Promise((resolve) =>
    dialog
      .open<PromptDialog, PromptData, string | null>(PromptDialog, {
        data,
        width: data.preview ? 'min(960px, 100vw)' : 'min(440px, 100vw)',
        maxWidth: '100vw',
      })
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

/** A motivo of a reason catalog as a dialog offers it (PLAN D147). */
export interface ReasonOption {
  readonly id: string;
  readonly nameEs: string;
  readonly isOther: boolean;
}

export interface ReasonData {
  readonly title: string;
  readonly body?: string;
  readonly confirm: string;
  /** The active motivos of the list, in order; «Otro» last. */
  readonly reasons: readonly ReasonOption[];
  /** Preselects the motivo of that name; a text that matches none preselects «Otro» with it. */
  readonly initial?: string;
  readonly destructive?: boolean;
  /** The API's limit for the «Otro» text (500 for motivos; 300 for a document's rejection). */
  readonly maxLength?: number;
  readonly hint?: string;
  /**
   * PLAN D155 (UX inspection R22): with a motivo other than «Otro», an optional short comment («Vencido: tiene más de 3 meses»)
   * under this label; its limit is `noteMaxLength`.
   */
  readonly noteLabel?: string;
  readonly noteMaxLength?: number;
}

/** What a motivo dialog answers: the catalog row, for «Otro» the text, and for any other the optional comment. */
export interface ReasonChoice {
  readonly reasonId: string;
  readonly reason: string | null;
  readonly note?: string | null;
}

/** The preselection of {@link ReasonDialog}: the row named `initial`, else «Otro» with it as the text. */
export function initialReason(reasons: readonly ReasonOption[], initial: string | undefined): { id: string | null; text: string } {
  if (!initial) return { id: null, text: '' };
  const named = reasons.find((r) => r.nameEs.toLocaleLowerCase('es-MX') === initial.trim().replace(/\.$/, '').toLocaleLowerCase('es-MX'));
  if (named) return { id: named.id, text: '' };
  return { id: reasons.find((r) => r.isOther)?.id ?? null, text: initial };
}

/** A motivo from a catalog (PLAN D147): No apto, Descartado, the rejection of a document; «Otro» asks for the text. */
@Component({
  selector: 'app-reason-dialog',
  imports: [ReactiveFormsModule, MatDialogTitle, MatDialogContent, MatDialogActions, MatFormField, MatLabel, MatError, MatHint, MatInput, MatButton, MatSelect, MatOption],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      @if (data.body) {
        <p>{{ data.body }}</p>
      }
      <form [formGroup]="form" (ngSubmit)="ok()" id="reason-form" novalidate>
        <mat-form-field class="field">
          <mat-label>Motivo</mat-label>
          <mat-select formControlName="reasonId" cdkFocusInitial>
            @for (r of data.reasons; track r.id) {
              <mat-option [value]="r.id">{{ r.nameEs }}</mat-option>
            }
          </mat-select>
          @if (data.hint && !isOther()) {
            <mat-hint>{{ data.hint }}</mat-hint>
          }
          <mat-error>Elige el motivo.</mat-error>
        </mat-form-field>
        @if (isOther()) {
          <mat-form-field class="field">
            <mat-label>Escribe el motivo</mat-label>
            <textarea matInput formControlName="text" rows="2"></textarea>
            @if (data.hint) {
              <mat-hint>{{ data.hint }}</mat-hint>
            }
            <mat-error>{{ textError() }}</mat-error>
          </mat-form-field>
        } @else if (data.noteLabel && chosen()) {
          <mat-form-field class="field">
            <mat-label>{{ data.noteLabel }}</mat-label>
            <input matInput formControlName="note" autocomplete="off" />
            <mat-hint>Opcional</mat-hint>
            <mat-error>{{ noteError() }}</mat-error>
          </mat-form-field>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" (click)="ref.close(null)">Cancelar</button>
      <button matButton="filled" type="submit" form="reason-form" [class.destructive]="data.destructive">{{ data.confirm }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    .field {
      width: 100%;
    }
  `,
})
export class ReasonDialog {
  readonly data = inject<ReasonData>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<ReasonDialog, ReasonChoice | null>);
  private readonly start = initialReason(this.data.reasons, this.data.initial);
  readonly form = new FormGroup({
    reasonId: new FormControl<string | null>(this.start.id, { validators: [Validators.required] }),
    text: new FormControl(this.start.text, { nonNullable: true, validators: [Validators.maxLength(this.data.maxLength ?? 500)] }),
    note: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(this.data.noteMaxLength ?? 150)] }),
  });
  readonly chosen = toSignal(this.form.controls.reasonId.valueChanges, { initialValue: this.start.id });
  readonly isOther = computed(() => !!this.data.reasons.find((r) => r.id === this.chosen())?.isOther);

  textError(): string | null {
    return errorMessage(this.form.controls.text);
  }

  noteError(): string | null {
    return errorMessage(this.form.controls.note);
  }

  ok(): void {
    this.form.markAllAsTouched();
    const id = this.form.controls.reasonId.value;
    if (!id) return;
    const text = this.form.controls.text.value.trim();
    if (this.isOther()) {
      if (text === '') {
        this.form.controls.text.setErrors({ required: true });
        return;
      }
      if (this.form.controls.text.invalid) return;
    } else if (this.form.controls.note.invalid) return;
    const note = this.form.controls.note.value.trim();
    this.ref.close({ reasonId: id, reason: this.isOther() ? text : null, note: !this.isOther() && note ? note : null });
  }
}

/** Resolves to the chosen motivo, or null when cancelled. */
export function chooseReason(dialog: MatDialog, data: ReasonData): Promise<ReasonChoice | null> {
  return new Promise((resolve) =>
    dialog
      .open<ReasonDialog, ReasonData, ReasonChoice | null>(ReasonDialog, { data, width: 'min(440px, 100vw)' })
      .afterClosed()
      .subscribe((r) => resolve(r ?? null)),
  );
}

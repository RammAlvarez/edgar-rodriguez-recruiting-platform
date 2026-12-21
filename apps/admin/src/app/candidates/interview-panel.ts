import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatAutocomplete, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatButton } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogActions, MatDialogContent, MatDialogRef, MatDialogTitle } from '@angular/material/dialog';
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { formatTimestamp } from '@platform/shared';
import { Session } from '@platform/ui/session';
import { cancelPanel } from '@platform/ui';
import type { InterviewDto, StaffOptionDto } from '../data/api-types';
import { OUTCOME, type InterviewOutcome } from '../data/recruiting-labels';
import { CandidatesRepository, RecruitersRepository } from '../data/recruiting-repositories';
import { PanelState } from '../clients/panel-base';
import { providePlatformSelect } from '@platform/ui/select-config';
import { DATE_PICKER, provideDateKeyPicker } from '@platform/ui/date-picker';

export interface InterviewPanelData {
  readonly candidateId: string;
  /** The person's name, for the clash warning (PLAN D120). */
  readonly candidateName: string;
  readonly interview: InterviewDto | null;
  /** A new interview that starts from another one (PLAN D142 «Reprogramar»): its entrevistador and lugar. */
  readonly copyOf?: InterviewDto | null;
}

/** The «Entrevistador» value that means «Con el cliente» (PLAN D142). */
export const WITH_CLIENT = 'cliente';

/** PLAN D142: «Asistió» and «No se presentó» only once the interview's time has passed (the API answers 400 before). */
export function resultAllowed(outcome: InterviewOutcome, scheduledAt: Date | null, now = new Date()): boolean {
  if (outcome !== 'attended' && outcome !== 'no_show') return true;
  return !!scheduledAt && scheduledAt.getTime() <= now.getTime();
}

/** «Con el cliente · Gabriela Villarreal», a team member, or «Sin entrevistador». */
export function interviewerLabel(i: Pick<InterviewDto, 'withClient' | 'clientContactName' | 'interviewerName'>): string {
  if (i.withClient) return i.clientContactName ? `Con el cliente · ${i.clientContactName}` : 'Con el cliente';
  return i.interviewerName ?? 'Sin entrevistador';
}

/**
 * PLAN D120: the same person has another pending interview within an hour. Saved anyway; the recruiter decides. PLAN D124: a
 * vacante outside the caller's scope is not named; the API sends that application's recruiter instead (or nobody).
 */
export function clashMessage(name: string, clash: NonNullable<InterviewDto['clash']>): string {
  const head = `Ojo: ${name} ya tiene una entrevista el ${formatTimestamp(new Date(clash.scheduledAt))}`;
  if (clash.openingName) return `${head} (${clash.openingName}).`;
  if (clash.recruiterName) return `${head} con otra persona del equipo (${clash.recruiterName}).`;
  return `${head} con otra vacante.`;
}

/**
 * The «Entrevistador» options: the active team, plus the stored entrevistador when she is no longer in it (deactivated, PLAN
 * D122) as «Laura Treviño (inactivo)», so the select still shows her and saving sends her back unchanged (the API only checks
 * a new entrevistador). Only once the team has loaded, so an active one never shows as inactive.
 */
export function interviewerOptions(
  staff: readonly StaffOptionDto[] | undefined,
  interview: Pick<InterviewDto, 'interviewerId' | 'interviewerName'> | null,
): { id: string; label: string }[] {
  const options = (staff ?? []).map((u) => ({ id: u.id, label: u.displayName }));
  const stored = interview?.interviewerId;
  if (staff && stored && !options.some((o) => o.id === stored)) {
    options.push({ id: stored, label: `${interview.interviewerName ?? 'Entrevistador'} (inactivo)` });
  }
  return options;
}

const pad = (n: number) => String(n).padStart(2, '0');
/** "yyyy-MM-dd" and "HH:mm" in the browser's zone. */
const toLocalDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toLocalTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/**
 * UX inspection T4 (PLAN D155): «Hora» is a list, every 30 minutes from 7:00 to 21:30, so the date field alone takes typing
 * and a year can no longer run into the time. A stored time off the list is kept as an extra option.
 */
export function timeOptions(current?: string | null): string[] {
  const list: string[] = [];
  for (let h = 7; h <= 21; h++) list.push(`${pad(h)}:00`, `${pad(h)}:30`);
  if (current && !list.includes(current)) {
    list.push(current);
    list.sort();
  }
  return list;
}

/** The interview's instant from the two fields, in the browser's zone; null while either is missing or the date is not real. */
export function scheduledFrom(date: string | null | undefined, time: string | null | undefined): Date | null {
  if (!date || !time || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const at = new Date(`${date}T${time}`);
  return Number.isNaN(at.getTime()) ? null : at;
}

/**
 * «Programar entrevista» / edit (DATA_MODEL §4.5): fecha y hora, entrevistador, lugar, resultado, notas. PLAN D142 (audit R-7):
 * a new interview's entrevistador is the signed-in user; «Con el cliente» names a contact of the vacante's client; «Lugar»
 * offers the client's sites (free text still allowed); «Asistió» / «No se presentó» only after the interview's time. Closes
 * with the saved interview (or nothing when cancelled).
 */
@Component({
  // «Todos» / «Sin …» options with a null value (kept out of the initial bundle, PLAN D62).
  providers: [...provideDateKeyPicker(), providePlatformSelect()],
  selector: 'app-interview-panel',
  imports: [...DATE_PICKER, ReactiveFormsModule, MatDialogTitle, MatDialogContent, MatDialogActions, MatFormField, MatLabel, MatError, MatHint, MatInput, MatSelect, MatOption, MatButton, MatAutocomplete, MatAutocompleteTrigger],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data.interview ? 'Editar entrevista' : 'Programar entrevista' }} de {{ data.candidateName }}</h2>
    <mat-dialog-content>
      <form class="panel-form" [formGroup]="form" (ngSubmit)="save()" id="interview-form" novalidate>
        <div class="when">
          <mat-form-field>
            <mat-label>Fecha</mat-label>
            <input matInput [matDatepicker]="datePicker" placeholder="dd/mm/aaaa" autocomplete="off" formControlName="date" min="2000-01-01" max="2099-12-31" />
            <mat-datepicker-toggle matIconSuffix [for]="datePicker" />
            <mat-datepicker #datePicker />
            <mat-error>{{ s.msg('date') ?? s.msg('scheduledAt') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Hora</mat-label>
            <mat-select formControlName="time">
              @for (t of times; track t) {
                <mat-option [value]="t">{{ t }}</mat-option>
              }
            </mat-select>
            <mat-error>{{ s.msg('time') }}</mat-error>
          </mat-form-field>
        </div>
        <mat-form-field>
          <mat-label>Entrevistador</mat-label>
          <mat-select formControlName="interviewerId">
            <mat-option [value]="null">Sin asignar</mat-option>
            @for (u of interviewers(); track u.id) {
              <mat-option [value]="u.id">{{ u.label }}</mat-option>
            }
            <mat-option [value]="withClient">Con el cliente</mat-option>
          </mat-select>
          <mat-error>{{ s.msg('interviewerId') }}</mat-error>
        </mat-form-field>
        @if (form.controls.interviewerId.value === withClient) {
          <mat-form-field>
            <mat-label>Contacto del cliente</mat-label>
            <mat-select formControlName="clientContactId">
              <mat-option [value]="null">Sin especificar</mat-option>
              @for (c of options()?.contacts ?? []; track c.id) {
                <mat-option [value]="c.id">{{ c.fullName }}@if (c.jobTitle) { · {{ c.jobTitle }} }</mat-option>
              }
            </mat-select>
            <mat-hint>{{ options()?.contacts?.length ? 'Quién entrevista por parte de ' + options()!.clientName : 'El cliente no tiene contactos registrados' }}</mat-hint>
            <mat-error>{{ s.msg('clientContactId') }}</mat-error>
          </mat-form-field>
        }
        <mat-form-field>
          <mat-label>Lugar</mat-label>
          <input matInput formControlName="location" autocomplete="off" [matAutocomplete]="places" />
          <mat-autocomplete #places="matAutocomplete">
            @for (site of sites(); track site.id) {
              <mat-option [value]="site.label">{{ site.label }}</mat-option>
            }
          </mat-autocomplete>
          <mat-hint>{{ options()?.sites?.length ? 'Elige un sitio del cliente o escribe otro lugar («Videollamada»)' : 'Dirección, sucursal o «Videollamada»' }}</mat-hint>
          <mat-error>{{ s.msg('location') }}</mat-error>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Resultado</mat-label>
          <mat-select formControlName="outcome">
            @for (o of outcomes; track o.value) {
              <mat-option [value]="o.value" [disabled]="!allowed(o.value)">{{ o.label }}</mat-option>
            }
          </mat-select>
          <mat-hint>{{ outcomeHint() }}</mat-hint>
          <mat-error>{{ s.msg('outcome') }}</mat-error>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Notas internas</mat-label>
          <textarea matInput formControlName="notes" rows="3"></textarea>
          <mat-hint>Solo las ve el equipo; el candidato y el cliente no</mat-hint>
          <mat-error>{{ s.msg('notes') }}</mat-error>
        </mat-form-field>
        @if (s.alert()) {
          <p class="form-alert" role="alert">{{ s.alert() }}</p>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" (click)="cancel()">Cancelar</button>
      <button matButton="filled" type="submit" form="interview-form" [disabled]="s.busy()">Guardar</button>
    </mat-dialog-actions>
  `,
  styles: `
    .when {
      display: grid;
      grid-template-columns: 3fr 2fr;
      gap: 12px;
    }
  `,
})
export class InterviewPanel {
  readonly data = inject<InterviewPanelData>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<InterviewPanel, InterviewDto | undefined>);
  private readonly candidates = inject(CandidatesRepository);
  private readonly snack = inject(MatSnackBar);
  private readonly staffList = inject(RecruitersRepository).staff();
  readonly options = this.candidates.interviewOptions(() => this.data.candidateId).value;
  readonly interviewers = computed(() => interviewerOptions(this.staffList.value(), this.data.interview));
  readonly outcomes = (Object.keys(OUTCOME) as InterviewOutcome[]).map((value) => ({ value, label: OUTCOME[value] }));
  readonly withClient = WITH_CLIENT;

  private readonly i = this.data.interview;
  private readonly from = this.i ?? this.data.copyOf ?? null;
  /** A new interview is the signed-in user's unless it copies another (PLAN D142). */
  private readonly me = inject(Session).me()?.id ?? null;
  readonly form = inject(FormBuilder).group({
    date: [this.i ? toLocalDate(new Date(this.i.scheduledAt)) : '', Validators.required],
    time: [this.i ? toLocalTime(new Date(this.i.scheduledAt)) : (null as string | null), Validators.required],
    interviewerId: [this.from ? (this.from.withClient ? WITH_CLIENT : (this.from.interviewerId ?? null)) : (this.me as string | null)],
    clientContactId: [this.from?.withClient ? (this.from.clientContactId ?? null) : (null as string | null)],
    location: [this.from?.location ?? '', Validators.maxLength(200)],
    outcome: [(this.i?.outcome ?? 'pending') as InterviewOutcome],
    notes: [this.i?.notes ?? '', Validators.maxLength(2000)],
  });
  readonly s = new PanelState(this.form);

  readonly times = timeOptions(this.i ? toLocalTime(new Date(this.i.scheduledAt)) : null);
  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  private readonly when = computed(() => scheduledFrom(this.value().date, this.value().time));
  private readonly typed = toSignal(this.form.controls.location.valueChanges, { initialValue: this.form.controls.location.value });
  /** The client's sites matching what is typed in «Lugar». */
  readonly sites = computed(() => {
    const q = (this.typed() ?? '').trim().toLowerCase();
    return (this.options()?.sites ?? []).filter((s) => !q || s.label.toLowerCase().includes(q));
  });

  constructor() {
    // A new interview at a client with a single site starts there (PLAN D142); anything typed wins.
    effect(() => {
      const sites = this.options()?.sites ?? [];
      untracked(() => {
        const location = this.form.controls.location;
        if (!this.i && sites.length === 1 && !location.value && location.pristine) location.setValue(sites[0].label);
      });
    });
  }

  allowed(outcome: InterviewOutcome): boolean {
    return resultAllowed(outcome, this.when());
  }

  readonly outcomeHint = computed(() =>
    this.allowed('attended')
      ? '«Cancelada» le avisa al candidato por correo'
      : 'El resultado se marca después de la entrevista',
  );

  cancel(): void {
    void cancelPanel(this.ref);
  }

  save(): Promise<void> {
    return this.s.run(async () => {
      const v = this.form.getRawValue();
      const scheduledAt = scheduledFrom(v.date, v.time);
      if (!scheduledAt) {
        this.form.controls.date.setErrors({ required: true });
        return;
      }
      const text = (x: string | null | undefined) => (x == null || x.trim() === '' ? null : x.trim());
      const client = v.interviewerId === WITH_CLIENT;
      const saved = await this.candidates.saveInterview(this.data.candidateId, this.i?.id ?? null, {
        scheduledAt,
        interviewerId: client ? null : (v.interviewerId ?? null),
        withClient: client,
        clientContactId: client ? (v.clientContactId ?? null) : null,
        location: text(v.location),
        outcome: v.outcome!,
        notes: text(v.notes),
      });
      // PLAN D134: the toast says when the candidate was emailed.
      const emailed = saved.emailedTo ? ` Le enviamos un correo a ${saved.emailedTo}.` : '';
      if (saved.clash) {
        this.snack.open(clashMessage(this.data.candidateName, saved.clash) + emailed, 'Entendido', { duration: 12000 });
      } else {
        const done = saved.outcome === 'cancelled' && this.i?.outcome !== 'cancelled' ? 'Entrevista cancelada' : this.i ? 'Entrevista actualizada' : 'Entrevista programada';
        this.snack.open(`${done}.${emailed}`, undefined, { duration: emailed ? 6000 : 4000 });
      }
      this.ref.close(saved);
    });
  }
}

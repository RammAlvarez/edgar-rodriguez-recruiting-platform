import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatAutocomplete, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialogActions, MatDialogContent, MatDialogRef, MatDialogTitle } from '@angular/material/dialog';
import { MatError, MatFormField, MatHint, MatLabel, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { cancelPanel, zodValidator } from '@platform/ui';
import { curp, decimalString, email, mobilePhone, rfcPerson } from '@platform/shared';
import { debounceTime, distinctUntilChanged, filter, switchMap } from 'rxjs';
import type { CandidateDetailDto, PersonSummaryDto, RecruitingSourceDto } from '../data/api-types';
import { CatalogsRepository } from '../data/repositories';
import { CandidatesRepository, OpeningsRepository, PeopleRepository } from '../data/recruiting-repositories';
import { inProcessWarning } from './other-applications';
import { PanelState } from '../clients/panel-base';

export interface CandidatePanelData {
  /** «Nuevo candidato» from a vacante: the Vacante is preset and read-only. */
  readonly openingId?: string;
  /** Recruiter workspace / cover mode: the API limits the vacantes to hers; nothing changes in the form. */
  readonly workspace?: boolean;
}

interface Duplicate {
  readonly id: string;
  readonly fullName: string;
  readonly isDeleted: boolean;
  readonly matchedOn: readonly string[];
}

/**
 * Neutral wording (audit A-14) and what was emailed (PLAN D134): «Se agregó a Sofía Garza Leal a HEB – Cajero. Le enviamos un
 * correo a sofia@… con su acceso a Mi postulación.»
 */
export function captureToast(c: { displayName: string; openingName: string; emailedTo?: string | null }): string {
  const base = `Se agregó a ${c.displayName} a ${c.openingName}.`;
  return c.emailedTo ? `${base} Le enviamos un correo a ${c.emailedTo} con su acceso a Mi postulación.` : base;
}

/** The vacante's sueldo as the form's text, to prefill «Sueldo ofrecido» (audit A-14, R-25). */
export function salaryText(monthlySalary: string | number | null | undefined): string {
  return monthlySalary == null || monthlySalary === '' ? '' : String(monthlySalary);
}

/**
 * UX inspection R5: what was typed in «Buscar persona» carried to «Crear nueva persona». 18 letters and digits are a CURP,
 * 10 digits a celular; otherwise words: the last two are the apellidos when there are three or more, the last one with two.
 */
export function prefillFromSearch(text: string): {
  firstNames: string;
  lastNamePaternal: string;
  lastNameMaternal: string;
  curp: string;
  mobilePhone: string;
} {
  const blank = { firstNames: '', lastNamePaternal: '', lastNameMaternal: '', curp: '', mobilePhone: '' };
  const t = text.trim();
  const digits = t.replace(/[\s\-()]/g, '');
  if (/^\d{10}$/.test(digits)) return { ...blank, mobilePhone: digits };
  if (/^[A-Za-z0-9]{18}$/.test(t)) return { ...blank, curp: t.toUpperCase() };
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length >= 3)
    return { ...blank, firstNames: words.slice(0, -2).join(' '), lastNamePaternal: words[words.length - 2]!, lastNameMaternal: words[words.length - 1]! };
  if (words.length === 2) return { ...blank, firstNames: words[0]!, lastNamePaternal: words[1]! };
  return { ...blank, firstNames: t };
}

const MATCHED: Record<string, string> = { curp: 'esa CURP', rfc: 'ese RFC', phone: 'ese celular', email: 'ese correo' };

/** «esa CURP y ese celular». */
export function matchedText(d: Pick<Duplicate, 'matchedOn'>): string {
  const parts = d.matchedOn.map((m) => MATCHED[m]).filter(Boolean);
  return parts.length <= 1 ? (parts[0] ?? 'esos datos') : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`;
}

/**
 * «Nuevo candidato» (SPEC §4.2, ARCHITECTURE §9 2b): find the person in the registry (nombre, CURP, celular) or capture a
 * new one, then the vacante as "Cliente – Puesto" (open / in-process only) with its one-line summary, fuente and sueldo.
 */
@Component({
  selector: 'app-candidate-panel',
  imports: [
    ReactiveFormsModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormField,
    MatLabel,
    MatError,
    MatHint,
    MatPrefix,
    MatInput,
    MatSelect,
    MatOption,
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatButtonToggleGroup,
    MatButtonToggle,
    MatButton,
    MatIcon,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Nuevo candidato</h2>
    <mat-dialog-content>
      <form class="panel-form" [formGroup]="form" (ngSubmit)="save()" id="candidate-form" novalidate>
        <h3 class="section-title">Persona</h3>
        <mat-button-toggle-group [value]="mode()" (change)="mode.set($event.value)" aria-label="Persona" class="person-mode">
          <mat-button-toggle value="existing">Buscar persona ya capturada</mat-button-toggle>
          <mat-button-toggle value="new">Crear nueva persona</mat-button-toggle>
        </mat-button-toggle-group>
        @if (mode() === 'existing') {
          <mat-form-field>
            <mat-label>Nombre, CURP o celular</mat-label>
            <mat-icon matPrefix fontSet="material-symbols-outlined">search</mat-icon>
            <!-- The panel opens on the search: typing right away finds the person (UX inspection R5). -->
            <input matInput [formControl]="search" [matAutocomplete]="people" autocomplete="off" cdkFocusInitial />
            <mat-autocomplete #people="matAutocomplete" [displayWith]="personName" (optionSelected)="pick($event.option.value)">
              @for (p of matches().items; track p.id) {
                <mat-option [value]="p">
                  {{ p.fullName }} <span class="muted">· {{ p.curp ?? p.mobilePhone ?? 'sin CURP' }}</span>
                </mat-option>
              }
              @if (noMatch()) {
                <!-- UX inspection R5: a search with no match leads to the capture, with what was typed. -->
                <mat-option [value]="CREATE">
                  <mat-icon fontSet="material-symbols-outlined">person_add</mat-icon>
                  No encontramos a nadie con «{{ matches().query }}». Crear nueva persona
                </mat-option>
              }
            </mat-autocomplete>
            @if (person()) {
              <mat-hint>Seleccionada: {{ person()!.fullName }}</mat-hint>
            } @else if (noMatch()) {
              <mat-hint>Sin coincidencias: elige «Crear nueva persona»</mat-hint>
            } @else {
              <mat-hint>Escribe al menos 3 caracteres</mat-hint>
            }
          </mat-form-field>
          <!-- PLAN D148 (audit R-2): the person is in process elsewhere, or was hired. A warning, never a block. -->
          @if (elsewhere(); as warning) {
            <p class="form-alert duplicate" role="status">{{ warning }}</p>
          }
        } @else {
          <div formGroupName="person" class="person">
            <mat-form-field>
              <mat-label>Nombre(s)</mat-label>
              <input matInput formControlName="firstNames" autocomplete="off" />
              <mat-error>{{ s.msg('person.firstNames') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Apellido paterno</mat-label>
              <input matInput formControlName="lastNamePaternal" autocomplete="off" />
              <mat-error>{{ s.msg('person.lastNamePaternal') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Apellido materno</mat-label>
              <input matInput formControlName="lastNameMaternal" autocomplete="off" />
              <mat-error>{{ s.msg('person.lastNameMaternal') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>CURP</mat-label>
              <input matInput formControlName="curp" class="mono" autocomplete="off" (blur)="checkDuplicates()" />
              <mat-hint>La fecha de nacimiento y el sexo se toman de la CURP</mat-hint>
              <mat-error>{{ s.msg('person.curp') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>RFC</mat-label>
              <input matInput formControlName="rfc" class="mono" autocomplete="off" (blur)="checkDuplicates()" />
              <mat-error>{{ s.msg('person.rfc') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Celular</mat-label>
              <input matInput type="tel" formControlName="mobilePhone" autocomplete="off" (blur)="checkDuplicates()" />
              <mat-hint>10 dígitos</mat-hint>
              <mat-error>{{ s.msg('person.mobilePhone') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Correo</mat-label>
              <input matInput type="email" formControlName="email" autocomplete="off" (blur)="checkDuplicates()" />
              <mat-hint>Le enviaremos su acceso a Mi postulación</mat-hint>
              <mat-error>{{ s.msg('person.email') }}</mat-error>
            </mat-form-field>
            @for (d of duplicates(); track d.id) {
              <p class="form-alert duplicate">
                Ya existe una persona con {{ matchedText(d) }}: <strong>{{ d.fullName }}</strong>.
                <button matButton type="button" (click)="useDuplicate(d)">Usar esa persona</button>
              </p>
            }
          </div>
        }

        <h3 class="section-title">Postulación</h3>
        <mat-form-field>
          <mat-label>Vacante</mat-label>
          <mat-select formControlName="jobOpeningId">
            @for (o of openings(); track o.id) {
              <mat-option [value]="o.id">{{ o.displayName }}</mat-option>
            }
          </mat-select>
          @if (selectedOpening(); as o) {
            <mat-hint>Solicitadas {{ o.headcountRequested }} · Contratadas {{ o.hired }} · Reclutador {{ o.leadRecruiterName ?? 'sin líder' }}</mat-hint>
          } @else if (openings().length === 0) {
            <mat-hint>No hay vacantes abiertas o en proceso.</mat-hint>
          }
          <mat-error>{{ s.msg('jobOpeningId') }}</mat-error>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Fuente</mat-label>
          <mat-select formControlName="source">
            @for (src of sources(); track src.id) {
              <mat-option [value]="src.id">{{ src.nameEs }}</mat-option>
            }
          </mat-select>
          <mat-error>{{ s.msg('source') ?? s.msg('sourceId') }}</mat-error>
        </mat-form-field>
        @if (selectedSource()?.isOther) {
          <mat-form-field>
            <mat-label>¿Cuál?</mat-label>
            <input matInput formControlName="sourceDetail" autocomplete="off" />
            <mat-hint>Por ejemplo: anuncio en la radio</mat-hint>
            <mat-error>{{ s.msg('sourceDetail') }}</mat-error>
          </mat-form-field>
        }
        @if (selectedSource()?.isReferral) {
          <mat-form-field>
            <mat-label>Referido por</mat-label>
            <input matInput formControlName="referredBy" autocomplete="off" />
            <mat-hint>Quién lo recomendó (opcional)</mat-hint>
            <mat-error>{{ s.msg('referredBy') }}</mat-error>
          </mat-form-field>
        }
        <mat-form-field>
          <mat-label>Sueldo ofrecido</mat-label>
          <input matInput formControlName="offeredSalary" inputmode="decimal" autocomplete="off" />
          <mat-hint>Mensual, en pesos; se toma del sueldo de la vacante</mat-hint>
          <mat-error>{{ s.msg('offeredSalary') }}</mat-error>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Comentarios</mat-label>
          <textarea matInput formControlName="comments" rows="3"></textarea>
          <mat-error>{{ s.msg('comments') }}</mat-error>
        </mat-form-field>
        @if (s.alert()) {
          <p class="form-alert" role="alert">{{ s.alert() }}</p>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" (click)="cancel()">Cancelar</button>
      <!-- UX inspection R8: several candidates for the same vacante in a row. -->
      <button matButton="outlined" type="button" (click)="save(true)" [disabled]="s.busy()">Guardar y capturar otro</button>
      <button matButton="filled" type="submit" form="candidate-form" [disabled]="s.busy()">Guardar</button>
    </mat-dialog-actions>
  `,
  styles: `
    mat-button-toggle-group {
      margin-bottom: 12px;
    }
    /* The selected option in the theme's primary color, with its check, and both halves the same width. */
    .person-mode {
      --mat-button-toggle-selected-state-background-color: var(--mat-sys-primary);
      --mat-button-toggle-selected-state-text-color: var(--mat-sys-on-primary);
      mat-button-toggle {
        flex: 1;
      }
    }
    .person {
      display: flex;
      flex-direction: column;
    }
    .duplicate {
      margin: 0 0 8px;
    }
  `,
})
export class CandidatePanel {
  readonly data = inject<CandidatePanelData>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<CandidatePanel, CandidateDetailDto | undefined>);
  private readonly candidates = inject(CandidatesRepository);
  private readonly peopleRepo = inject(PeopleRepository);
  private readonly snack = inject(MatSnackBar);
  private readonly options = inject(OpeningsRepository).options();

  private readonly catalogs = inject(CatalogsRepository).catalogs();
  /** «Fuentes de reclutamiento» (PLAN D153): the active rows, in the catalog's order. */
  readonly sources = computed<RecruitingSourceDto[]>(() => (this.catalogs.value()?.sources ?? []).filter((x) => x.isActive));
  readonly CREATE = '__create__';
  readonly mode = signal<'existing' | 'new'>('new');
  readonly person = signal<PersonSummaryDto | null>(null);
  /** PLAN D131 (audit R-17): people with the same CURP, RFC, celular or correo; only CURP / RFC block the save. */
  readonly duplicates = signal<Duplicate[]>([]);
  readonly matchedText = matchedText;

  private readonly fb = inject(FormBuilder);
  readonly search = this.fb.nonNullable.control('');
  readonly form = this.fb.group({
    person: this.fb.nonNullable.group({
      firstNames: ['', [Validators.required, Validators.maxLength(80)]],
      lastNamePaternal: ['', [Validators.required, Validators.maxLength(60)]],
      lastNameMaternal: ['', Validators.maxLength(60)],
      curp: ['', zodValidator(curp)],
      rfc: ['', zodValidator(rfcPerson)],
      mobilePhone: ['', zodValidator(mobilePhone)],
      email: ['', zodValidator(email)],
    }),
    jobOpeningId: [{ value: this.data.openingId ?? (null as string | null), disabled: !!this.data.openingId }, Validators.required],
    source: [null as string | null, Validators.required],
    sourceDetail: ['', Validators.maxLength(200)],
    referredBy: ['', Validators.maxLength(120)],
    offeredSalary: ['', zodValidator(decimalString())],
    comments: ['', Validators.maxLength(2000)],
  });
  readonly s = new PanelState(this.form);
  private readonly sourceId = toSignal(this.form.controls.source.valueChanges, { initialValue: null as string | null });
  readonly selectedSource = computed(() => this.sources().find((x) => x.id === this.sourceId()));

  private readonly selectedId = toSignal(this.form.controls.jobOpeningId.valueChanges, { initialValue: this.data.openingId ?? null });
  readonly openings = computed(() => this.options.value() ?? []);
  readonly selectedOpening = computed(() => this.openings().find((o) => o.id === (this.form.controls.jobOpeningId.value ?? this.selectedId())));

  constructor() {
    // «Sueldo ofrecido» starts as the vacante's sueldo, until the recruiter types her own (audit A-14, R-25).
    effect(() => {
      const o = this.selectedOpening();
      const salary = this.form.controls.offeredSalary;
      if (o && !salary.dirty) salary.setValue(salaryText(o.monthlySalary));
    });
  }

  readonly matches = toSignal(
    this.search.valueChanges.pipe(
      // The «Crear nueva persona» option writes its value into the box before `pick` runs: never a search.
      filter((v): v is string => typeof v === 'string' && v !== this.CREATE),
      debounceTime(250),
      distinctUntilChanged(),
      switchMap((v) => {
        const query = v.trim();
        return query.length >= 3
          ? this.peopleRepo.search(query).then((items) => ({ query, items }))
          : Promise.resolve({ query: '', items: [] as PersonSummaryDto[] });
      }),
    ),
    { initialValue: { query: '', items: [] as PersonSummaryDto[] } },
  );
  /** The search found nobody (UX inspection R5). */
  readonly noMatch = computed(() => this.matches().query.length >= 3 && this.matches().items.length === 0 && !this.person());

  readonly personName = (p: PersonSummaryDto | string | null) => (typeof p === 'string' ? p : (p?.fullName ?? ''));

  pick(p: PersonSummaryDto | string): void {
    if (typeof p === 'string') {
      this.createFromSearch();
      return;
    }
    this.person.set(p);
    void this.lookElsewhere(p.id);
  }

  /** «Ya está en proceso en … con …» for the person picked (PLAN D148). */
  readonly elsewhere = signal<string | null>(null);

  private async lookElsewhere(personId: string): Promise<void> {
    this.elsewhere.set(null);
    const applications = await this.candidates.applicationsOf(personId).catch(() => []);
    if (this.person()?.id === personId) this.elsewhere.set(inProcessWarning(applications));
  }

  /** «Crear nueva persona» with the names, CURP or celular typed in the search (UX inspection R5). */
  createFromSearch(): void {
    const typed = this.matches().query;
    // Emitted: the search starts over, so going back to «Buscar persona» shows no stale «No encontramos…».
    this.search.setValue('');
    this.form.controls.person.patchValue(prefillFromSearch(typed));
    this.form.controls.person.markAsDirty();
    this.mode.set('new');
    void this.checkDuplicates();
  }

  cancel(): void {
    void cancelPanel(this.ref);
  }

  async checkDuplicates(): Promise<void> {
    const p = this.form.controls.person.controls;
    const query: Record<string, string> = {};
    const curpValue = p.curp.value.trim().toUpperCase();
    const rfcValue = p.rfc.value.trim().toUpperCase();
    const phone = p.mobilePhone.value.replace(/\D/g, '');
    const mail = p.email.value.trim();
    if (curpValue.length === 18) query['curp'] = curpValue;
    if (rfcValue.length === 13) query['rfc'] = rfcValue;
    if (phone.length === 10) query['phone'] = phone;
    if (mail.includes('@')) query['email'] = mail;
    if (Object.keys(query).length === 0) {
      this.duplicates.set([]);
      return;
    }
    const found = await this.peopleRepo.duplicates(query);
    this.duplicates.set(found.filter((d) => !d.isDeleted));
  }

  useDuplicate(d: Duplicate): void {
    this.person.set({ id: d.id, fullName: d.fullName, curp: null, rfc: null, mobilePhone: null, email: null });
    void this.lookElsewhere(d.id);
    this.search.setValue(d.fullName, { emitEvent: false });
    this.mode.set('existing');
    this.duplicates.set([]);
  }

  /** `another`: «Guardar y capturar otro» (UX inspection R8) keeps the vacante, the fuente and the sueldo for the next one. */
  save(another = false): Promise<void> {
    // The person block is validated only when capturing a new person.
    const personGroup = this.form.controls.person;
    if (this.mode() === 'existing') personGroup.disable({ emitEvent: false });
    else personGroup.enable({ emitEvent: false });
    if (this.mode() === 'existing' && !this.person()) {
      this.s.alert.set('Busca y elige a la persona, o captura una nueva.');
      return Promise.resolve();
    }
    return this.s.run(async () => {
      const v = this.form.getRawValue();
      const text = (x: string | null | undefined) => (x == null || x.trim() === '' ? null : x.trim());
      const p = v.person;
      const created = await this.candidates.create({
        personId: this.mode() === 'existing' ? this.person()!.id : null,
        person:
          this.mode() === 'new'
            ? {
                firstNames: p.firstNames.trim(),
                lastNamePaternal: p.lastNamePaternal.trim(),
                lastNameMaternal: text(p.lastNameMaternal),
                birthDate: null,
                birthState: null,
                gender: null,
                isForeign: false,
                curp: text(p.curp),
                rfc: text(p.rfc),
                nss: null,
                mobilePhone: text(p.mobilePhone),
                email: text(p.email),
                street: null,
                extNumber: null,
                neighborhood: null,
                postalCode: null,
                municipality: null,
                state: null,
                source: this.selectedSource()?.nameEs ?? null,
                notes: null,
              }
            : null,
        jobOpeningId: v.jobOpeningId!,
        source: null,
        sourceId: v.source,
        sourceDetail: this.selectedSource()?.isOther ? text(v.sourceDetail) : null,
        offeredSalary: text(v.offeredSalary),
        comments: text(v.comments),
        capturedAt: null,
        referredBy: this.selectedSource()?.isReferral ? text(v.referredBy) : null,
      });
      this.snack.open(captureToast(created), undefined, { duration: created.emailedTo ? 8000 : 5000 });
      if (!another) {
        this.ref.close(created);
        return;
      }
      this.startAnother();
    });
  }

  /** The person's fields, the search and the comments start over; the vacante, fuente and sueldo stay (R8). */
  private startAnother(): void {
    this.person.set(null);
    this.elsewhere.set(null);
    this.duplicates.set([]);
    this.search.setValue('');
    this.form.controls.person.reset();
    this.form.controls.comments.reset('');
    this.form.controls.referredBy.reset('');
    this.form.controls.sourceDetail.reset('');
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.mode.set('new');
  }
}

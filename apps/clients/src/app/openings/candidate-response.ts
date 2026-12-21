import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { apiMessage } from '@platform/api-client';
import { CLIENT_RESPONSE, clientResponseDetail } from '@platform/shared';
import { TimestampPipe } from '@platform/ui/pipes';
import { providePlatformSelect } from '@platform/ui/select-config';
import {
  ClientPortal,
  type ClientCandidateDto,
  type ClientResponseDto,
  type ClientResponseRequest,
} from '../data/portal';

type Kind = ClientResponseDto['kind'];

/** What the inline form holds before it is sent. */
export interface ResponseDraft {
  reason: string | null;
  otherReason: string;
  preferredDates: string;
  notes: string;
}

/** The request for an answer: only the fields that kind carries (PLAN D145). */
export function responseRequest(kind: Kind, d: ResponseDraft): ClientResponseRequest {
  const text = (v: string) => v.trim() || null;
  return {
    kind,
    reason: kind === 'not_interested' ? d.reason : null,
    otherReason: kind === 'not_interested' && d.reason === 'Otro' ? text(d.otherReason) : null,
    preferredDates: kind === 'interview_requested' ? text(d.preferredDates) : null,
    notes: text(d.notes),
  };
}

/** Whether the form may be sent: «No me interesa» needs a motivo, and «Otro» its text. */
export function canSend(kind: Kind, d: ResponseDraft): boolean {
  if (kind !== 'not_interested') return true;
  return !!d.reason && (d.reason !== 'Otro' || !!d.otherReason.trim());
}

/**
 * «Me interesa» when it is already the answer in force does nothing (review round 1): the button is off and a click is ignored.
 * The other two open their form, which may change the details; the API ignores an identical repeat.
 */
export function alreadyAnswered(kind: Kind, current: Kind | null | undefined): boolean {
  return kind === 'interested' && current === 'interested';
}

/** «Le avisamos a Mónica Soto.» or, with no responsable, «Le avisamos al equipo.» */
export function sentToast(lead: string | null | undefined): string {
  return lead
    ? `Respuesta enviada. Le avisamos a ${lead}.`
    : 'Respuesta enviada. Le avisamos al equipo.';
}

/**
 * The client's answer about one presented candidate (audit R-11, C-1; PLAN D145): «Me interesa» at once; «Agendar entrevista»
 * (días preferidos, notas) and «No me interesa» (motivo) open a short form under the card. The answer in force is shown and can
 * be changed.
 */
@Component({
  selector: 'app-candidate-response',
  // PLAN D62: the select defaults here, not in app.config, so `mat-select` stays out of the initial bundle.
  providers: [providePlatformSelect()],
  imports: [
    FormsModule,
    MatButton,
    MatIcon,
    MatFormField,
    MatLabel,
    MatInput,
    MatSelect,
    MatOption,
    TimestampPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (candidate().response; as r) {
      <p class="current">
        Tu respuesta: <strong>{{ labels[r.kind].action }}</strong>
        @if (detail(r); as text) {
          <span> · {{ text }}</span>
        }
        <span class="muted"> · {{ r.at | timestamp }}</span>
      </p>
    }
    @if (candidate().canRespond) {
      <div
        class="actions"
        role="group"
        [attr.aria-label]="'Tu respuesta sobre ' + candidate().name"
      >
        @for (k of kinds; track k) {
          <button
            [matButton]="candidate().response?.kind === k ? 'filled' : 'outlined'"
            type="button"
            [disabled]="busy() || answered(k, candidate().response?.kind)"
            [attr.aria-pressed]="candidate().response?.kind === k"
            (click)="choose(k)"
          >
            <mat-icon fontSet="material-symbols-outlined">{{ labels[k].icon }}</mat-icon
            >{{ labels[k].action }}
          </button>
        }
      </div>
    }
    @if (open(); as k) {
      <form class="form" (ngSubmit)="send(k)">
        @if (k === 'not_interested') {
          <mat-form-field subscriptSizing="dynamic">
            <mat-label>Motivo</mat-label>
            <mat-select name="reason" [(ngModel)]="draft.reason" required>
              @for (m of reasons(); track m) {
                <mat-option [value]="m">{{ m }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          @if (draft.reason === 'Otro') {
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>¿Cuál?</mat-label>
              <input
                matInput
                name="otherReason"
                [(ngModel)]="draft.otherReason"
                maxlength="300"
                required
              />
            </mat-form-field>
          }
        }
        @if (k === 'interview_requested') {
          <mat-form-field subscriptSizing="dynamic">
            <mat-label>Días u horarios que prefieres (opcional)</mat-label>
            <input
              matInput
              name="preferredDates"
              [(ngModel)]="draft.preferredDates"
              maxlength="300"
            />
          </mat-form-field>
        }
        <mat-form-field subscriptSizing="dynamic">
          <mat-label>Notas para el equipo (opcional)</mat-label>
          <textarea
            matInput
            name="notes"
            [(ngModel)]="draft.notes"
            rows="2"
            maxlength="1000"
          ></textarea>
        </mat-form-field>
        @if (error()) {
          <p class="form-alert" role="alert">{{ error() }}</p>
        }
        <div class="form-actions">
          <button matButton type="button" (click)="open.set(null)">Cancelar</button>
          <button matButton="filled" type="submit" [disabled]="busy() || !ready(k)">
            Enviar respuesta
          </button>
        </div>
      </form>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 8px;
    }
    .current {
      margin: 0;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-width: 480px;
    }
    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
  `,
})
export class CandidateResponse {
  private readonly portal = inject(ClientPortal);
  private readonly snack = inject(MatSnackBar);

  readonly candidate = input.required<ClientCandidateDto>();
  /** The motivos of «No me interesa», as the API sends them. */
  readonly reasons = input<readonly string[]>([]);
  /** The vacante's responsable, named in the toast. */
  readonly lead = input<string | null | undefined>(null);

  readonly labels = CLIENT_RESPONSE;
  readonly kinds = Object.keys(CLIENT_RESPONSE) as Kind[];
  readonly detail = clientResponseDetail;
  readonly open = signal<Kind | null>(null);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  draft: ResponseDraft = { reason: null, otherReason: '', preferredDates: '', notes: '' };

  ready(kind: Kind): boolean {
    return canSend(kind, this.draft);
  }

  readonly answered = alreadyAnswered;

  choose(kind: Kind): void {
    if (alreadyAnswered(kind, this.candidate().response?.kind)) return;
    this.error.set(null);
    if (kind === 'interested') {
      this.open.set(null);
      void this.send(kind);
      return;
    }
    this.draft = { reason: null, otherReason: '', preferredDates: '', notes: '' };
    this.open.set(kind);
  }

  async send(kind: Kind): Promise<void> {
    if (this.busy() || !canSend(kind, this.draft)) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.portal.respond(this.candidate().id, responseRequest(kind, this.draft));
      this.open.set(null);
      this.snack.open(sentToast(this.lead()), undefined, { duration: 4000 });
    } catch (e) {
      const message = apiMessage(e, 'No se pudo enviar tu respuesta. Inténtalo de nuevo.');
      if (this.open()) this.error.set(message);
      else this.snack.open(message, undefined, { duration: 6000 });
    } finally {
      this.busy.set(false);
    }
  }
}

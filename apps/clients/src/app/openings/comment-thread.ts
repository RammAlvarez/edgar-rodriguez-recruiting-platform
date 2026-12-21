import { ChangeDetectionStrategy, Component, inject, input, signal, viewChild } from '@angular/core';
import { FormBuilder, FormGroupDirective, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute } from '@angular/router';
import { apiMessage } from '@platform/api-client';
import { TimestampPipe } from '@platform/ui/pipes';
import { providePlatformSelect } from '@platform/ui/select-config';
import { ClientPortal, type ClientCandidateDto } from '../data/portal';
import { commentSentToast, emptyThreadText } from './news';

/** «Comentarios» of a vacante (SPEC §4.6): the thread between the client and the recruiters; only messages meant for the client. */
@Component({
  selector: 'app-comment-thread',
  // PLAN D62: the select defaults here, not in app.config, so `mat-select` stays out of the initial bundle.
  providers: [providePlatformSelect()],
  imports: [ReactiveFormsModule, MatFormField, MatLabel, MatInput, MatSelect, MatOption, MatButton, TimestampPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="thread" aria-live="polite">
      @for (c of comments.value() ?? []; track c.id) {
        <div class="message" [class.mine]="c.fromClient">
          <div class="meta">{{ c.author }} · {{ c.createdAt | timestamp }}</div>
          @if (c.candidateName) {
            <div class="about">Sobre: {{ c.candidateName }}</div>
          }
          <div class="body">{{ c.body }}</div>
        </div>
      } @empty {
        @if (comments.value()) {
          <p class="muted">{{ emptyText(lead()) }}</p>
        }
      }
    </div>
    <form [formGroup]="form" (ngSubmit)="send()" novalidate>
      <!-- PLAN D145: a message may be about one of the candidates seen by name. -->
      @if (candidates().length) {
        <mat-form-field subscriptSizing="dynamic">
          <mat-label>Sobre (opcional)</mat-label>
          <mat-select formControlName="candidateId">
            <mat-option [value]="null">Toda la vacante</mat-option>
            @for (c of candidates(); track c.id) {
              <mat-option [value]="c.id">{{ c.name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      }
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Escribe un comentario</mat-label>
        <textarea matInput formControlName="body" rows="2" maxlength="2000"></textarea>
      </mat-form-field>
      @if (error()) {
        <p class="form-alert" role="alert">{{ error() }}</p>
      }
      <button matButton="filled" type="submit" [disabled]="busy() || form.invalid">Enviar</button>
    </form>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .thread {
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-height: 420px;
      overflow-y: auto;
    }
    .message {
      align-self: flex-start;
      max-width: 85%;
      padding: 8px 12px;
      border-radius: 12px;
      background: var(--mat-sys-surface-container);
      &.mine {
        align-self: flex-end;
        background: var(--mat-sys-primary-container);
        color: var(--mat-sys-on-primary-container);
      }
      .meta {
        font: var(--mat-sys-label-small);
        opacity: 0.8;
      }
      .about {
        font: var(--mat-sys-label-medium);
      }
      .body {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 8px;
      button {
        align-self: flex-end;
      }
    }
  `,
})
export class CommentThread {
  private readonly portal = inject(ClientPortal);
  private readonly snack = inject(MatSnackBar);
  readonly emptyText = emptyThreadText;
  /** From the route (the vacante detail), read in the field initializer: the live query starts before inputs are bound. */
  private readonly openingId = inject(ActivatedRoute).snapshot.paramMap.get('id')!;
  readonly comments = this.portal.comments(() => this.openingId);
  /** Identified candidates of the vacante (PLAN D145). */
  readonly candidates = input<readonly ClientCandidateDto[]>([]);
  /** The vacante's responsable (audit C-7). */
  readonly lead = input<string | null | undefined>(null);
  readonly form = inject(FormBuilder).group({
    body: ['', [Validators.required, Validators.pattern(/\S/)]],
    candidateId: [null as string | null],
  });
  /** resetForm() also clears «submitted», so the emptied box is not shown as an error (D-009). */
  private readonly formDirective = viewChild.required(FormGroupDirective);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  async send(): Promise<void> {
    if (this.form.invalid) return;
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.portal.post(this.openingId, (this.form.controls.body.value ?? '').trim(), this.form.controls.candidateId.value);
      this.formDirective().resetForm();
      this.snack.open(commentSentToast(this.lead()), undefined, { duration: 4000 });
    } catch (e) {
      this.error.set(apiMessage(e, 'No se pudo enviar. Inténtalo de nuevo.'));
    } finally {
      this.busy.set(false);
    }
  }
}

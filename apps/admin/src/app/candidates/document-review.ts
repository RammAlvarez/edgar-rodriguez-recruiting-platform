import { inject, Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ApiError, apiMessage } from '@platform/api-client';
import type { ChecklistItem } from '@platform/ui/document-checklist';
import type { ReasonDto } from '../data/api-types';
import { CandidatesRepository, PeopleRepository } from '../data/recruiting-repositories';
import { chooseReason, prompt } from '../openings/prompt-dialog';

/**
 * «Validar» and «Rechazar» on a checklist row (candidate profile and employee record). Validating a type that expires asks
 * its date first (PLAN D115): «Vigente hasta» when the type has no fixed validity, «Fecha de emisión» when it has one. The
 * field starts with the date recorded at upload, if any, and is otherwise empty and required: never a made-up default such
 * as today, so the reviewer reads it from the document (review round 2).
 * Both send the status the page showed; a 409 (someone decided meanwhile, D116) shows the API's message and reloads the
 * checklist. A rejection's toast says whether the candidate was emailed (D117).
 */
@Injectable({ providedIn: 'root' })
export class DocumentReview {
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly people = inject(PeopleRepository);
  private readonly candidates = inject(CandidatesRepository);

  async validate(item: ChecklistItem, reload: () => void): Promise<void> {
    const d = item.current;
    if (!d) return;
    let dates: { issuedAt?: string; expiresAt?: string } = {};
    if (item.hasExpiry) {
      const fixed = item.validityDays != null;
      // UX inspection R21: the document beside the date, so the reviewer reads it there; without its link the date is still asked.
      const preview = await this.people.url(d.id, false).then((r) => r.url, () => null);
      const value = await prompt(this.dialog, {
        title: `Validar ${item.nameEs}`,
        body: fixed
          ? `Vence ${item.validityDays} días después de la fecha de emisión que aparece en el documento.`
          : 'Escribe la fecha de vigencia que aparece en el documento.',
        label: fixed ? 'Fecha de emisión' : 'Vigente hasta',
        confirm: 'Validar',
        kind: 'date',
        initial: (fixed ? d.issuedAt : d.status === 'expired' ? null : d.expiresAt) ?? '',
        preview,
        yearShortcut: !fixed,
      });
      if (value === null) return;
      dates = fixed ? { issuedAt: value } : { expiresAt: value };
    }
    await this.run(() => this.people.validate(d, dates), () => 'Documento validado', reload);
  }

  /** `toCandidate`: the row is a candidate's, so the toast says whether they were emailed (an employee's never is, D107). */
  async reject(item: ChecklistItem, reload: () => void, toCandidate = true): Promise<void> {
    const d = item.current;
    if (!d) return;
    // PLAN D147: a motivo of «Motivos de rechazo de documento»; «Otro» asks for the text the person reads. Review round 2: without
    // its catalog the motivo cannot be chosen — say why and leave the document as it is (like the stage move).
    let reasons: ReasonDto[];
    try {
      reasons = await this.candidates.reasons('document_rejection');
    } catch (e) {
      this.snack.open(apiMessage(e, 'No se pudieron cargar los motivos. Inténtalo de nuevo.'), undefined, { duration: 6000 });
      return;
    }
    const choice = await chooseReason(this.dialog, {
      title: `Rechazar ${item.nameEs}`,
      confirm: 'Rechazar',
      reasons,
      destructive: true,
      maxLength: 300,
      hint: 'La persona lo verá.',
      noteLabel: 'Comentario para la persona',
      noteMaxLength: 150,
    });
    if (!choice) return;
    await this.run(
      () => this.people.reject(d, choice.reason, choice.reasonId, choice.note ?? null),
      (r) =>
        !toCandidate
          ? 'Documento rechazado'
          : r.candidateEmailed
            ? 'Documento rechazado. Se envió correo al candidato.'
            : 'Documento rechazado. No se envió correo al candidato.',
      reload,
    );
  }

  private async run<T>(work: () => Promise<T>, done: (result: T) => string, reload: () => void): Promise<void> {
    try {
      const result = await work();
      this.snack.open(done(result), undefined, { duration: 5000 });
    } catch (e) {
      this.snack.open(apiMessage(e, 'Ocurrió un error inesperado.'), undefined, { duration: 6000 });
      // Someone else decided it meanwhile: show what they decided.
      if (e instanceof ApiError && e.status === 409) reload();
    }
  }
}

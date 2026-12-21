import { inject, Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { NavigationStart, Router } from '@angular/router';
import { apiMessage } from '@platform/api-client';
import { openSidePanel } from '@platform/ui';
import { Session } from '@platform/ui/session';
import { filter, type Observable } from 'rxjs';
import type { InterviewDto, MoveStageResultDto, ReasonDto } from '../data/api-types';
import { STAGE, type CandidateStage } from '../data/recruiting-labels';
import { CandidatesRepository } from '../data/recruiting-repositories';
import { chooseReason, prompt } from '../openings/prompt-dialog';
import { hire } from './hire-dialog';
import { InterviewPanel, type InterviewPanelData } from './interview-panel';
import { closable } from './other-applications';

/**
 * The documents part of the hire dialog (PLAN D114): what is missing and what nobody validated yet, by name.
 * « Faltan 2 documentos obligatorios: RFC, NSS. Sin revisar: CURP.»
 */
export function hireWarning(missing: readonly string[], unreviewed: readonly string[]): string {
  const parts: string[] = [];
  if (missing.length)
    parts.push(` ${missing.length === 1 ? 'Falta 1 documento obligatorio' : `Faltan ${missing.length} documentos obligatorios`}: ${missing.join(', ')}.`);
  if (unreviewed.length) parts.push(` Sin revisar: ${unreviewed.join(', ')}.`);
  return parts.join('');
}

/** PLAN D129: what staff are told when the client will see only initials of a selected candidate. */
export const TRANSFER_WARNING = 'El candidato aún no autoriza compartir sus datos con el cliente; verá solo sus iniciales.';

/** The chip «Pendiente de autorización»: at Apto or Contratado without the candidate's transfer consent (PLAN D129). */
export function pendingAuthorization(c: { stage: CandidateStage; clientTransferAuthorized: boolean }): boolean {
  return (c.stage === 'suitable' || c.stage === 'hired') && !c.clientTransferAuthorized;
}

/** The warning a move to Apto or Contratado carries, never a block; null when there is nothing to say. */
export function transferWarning(to: CandidateStage, authorized: boolean | undefined): string | null {
  return (to === 'suitable' || to === 'hired') && authorized === false ? TRANSFER_WARNING : null;
}

/** PLAN D132: leaving Apto, No apto or Descartado for anything but Contratado needs a reason (the API answers 400 without one). */
export function reversesDecision(from: CandidateStage, to: CandidateStage): boolean {
  return (from === 'suitable' || from === 'not_suitable' || from === 'discarded') && to !== 'hired' && from !== to;
}

/** The body of the reason dialog: leaving Apto reminds that the client already saw the candidate. */
export function reverseBody(from: CandidateStage, to: CandidateStage, authorized: boolean | undefined): string {
  const seen =
    from === 'suitable'
      ? authorized === false
        ? ' El cliente ya lo vio en su portal (solo con sus iniciales).'
        : ' El cliente ya vio su nombre.'
      : '';
  return `Pasa de ${STAGE[from].label} a ${STAGE[to].label}.${seen} El motivo queda en el historial.`;
}

/**
 * The body of the No apto / Descartado dialog (PLAN D147): what happens, and — when it reverses a decision or undoes a hire — what
 * that means.
 */
export function closingBody(from: CandidateStage, to: CandidateStage, authorized: boolean | undefined): string {
  // PLAN D151: an application still in process gets a short closing email, never the motivo.
  const effects = 'Sus entrevistas pendientes se cancelan y le enviamos un correo breve de cierre, sin el motivo.';
  if (from === 'hired') return 'Deshace la contratación: la vacante puede volver a quedar en proceso. No se le envía correo.';
  if (from === 'not_suitable' || from === 'discarded') return `${reverseBody(from, to, authorized)} No se le envía otro correo.`;
  return reversesDecision(from, to) ? `${reverseBody(from, to, authorized)} ${effects}` : effects;
}

/** PLAN D142: the toast's line for the interviews a move to an exit stage called off. */
export function cancelledInterviewsText(n: number): string {
  return n <= 0 ? '' : n === 1 ? ' Se canceló 1 entrevista pendiente.' : ` Se cancelaron ${n} entrevistas pendientes.`;
}

/** PLAN D148: the toast's line for the other applications a hire closed. */
export function othersClosedText(n: number): string {
  return n <= 0 ? '' : n === 1 ? ' Se cerró su otra postulación.' : ` Se cerraron sus otras ${n} postulaciones.`;
}

/** PLAN D142: a move to Entrevista opens «Programar entrevista» unless one is already pending and upcoming. */
export function needsInterview(interviews: readonly Pick<InterviewDto, 'outcome' | 'scheduledAt'>[], now = new Date()): boolean {
  return !interviews.some((i) => i.outcome === 'pending' && new Date(i.scheduledAt).getTime() > now.getTime());
}

/** The warning when «Programar entrevista» is closed without saving after a move to Entrevista (PLAN D142). */
export function noInterviewWarning(name: string): string {
  return `${name} quedó en Entrevista sin entrevista programada.`;
}

/**
 * A stage move from the Kanban or the candidate detail (SPEC §4.3, PLAN D72): asks the motivo for No apto / Descartado
 * and the fecha de ingreso for Contratado, then shows "HEB – Auxiliar de limpieza: 2 de 3 cubiertas" for a hire.
 * Moving out of Contratado (D109) is for an Administrador only and asks for the reason the API requires. The API answers 403
 * to a Reclutador and judges the signed-in user, so an Administrador in «Ver como reclutador» still may; this check does
 * the same.
 */
@Injectable({ providedIn: 'root' })
export class StageMove {
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly candidates = inject(CandidatesRepository);
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  /** Whether the stage menu (or a drag) may take a candidate out of `stage`: Contratado only for an Administrador (D109). */
  canLeave(stage: CandidateStage): boolean {
    return stage !== 'hired' || this.session.me()?.role === 'administrator';
  }

  /**
   * Null when cancelled or refused (the API's message is shown). `suggestedReason` starts the motivo dialog (PLAN D142: «No se
   * presentó a la entrevista»). A move to Entrevista then opens «Programar entrevista» (PLAN D142).
   */
  async move(
    candidate: { id: string; displayName: string; stage: CandidateStage; clientTransferAuthorized?: boolean; capturedAt?: string },
    to: CandidateStage,
    options: { suggestedReason?: string } = {},
  ): Promise<MoveStageResultDto | null> {
    const privacy = transferWarning(to, candidate.clientTransferAuthorized);
    let reason: string | null = null;
    let reasonId: string | null = null;
    let hiredAt: string | null = null;
    if (to === 'not_suitable' || to === 'discarded') {
      // PLAN D147: a motivo of the No apto / Descartado catalog; «Otro» asks for the text.
      if (candidate.stage === 'hired' && !this.canLeave(candidate.stage)) return null;
      // Review round 1: without its catalog the motivo cannot be chosen — say why and leave the candidate where it is.
      let reasons: ReasonDto[];
      try {
        reasons = await this.candidates.reasons(to);
      } catch (e) {
        this.snack.open(apiMessage(e, 'No se pudieron cargar los motivos. Inténtalo de nuevo.'), undefined, { duration: 6000 });
        return null;
      }
      const choice = await chooseReason(this.dialog, {
        title: `${STAGE[to].label}: ${candidate.displayName}`,
        body: closingBody(candidate.stage, to, candidate.clientTransferAuthorized),
        confirm: `Marcar como ${STAGE[to].label.toLowerCase()}`,
        reasons,
        initial: options.suggestedReason,
        destructive: candidate.stage === 'hired',
      });
      if (choice === null) return null;
      reasonId = choice.reasonId;
      reason = choice.reason;
    } else if (candidate.stage === 'hired' && to !== 'hired') {
      if (!this.canLeave(candidate.stage)) return null;
      reason = await prompt(this.dialog, {
        title: `Deshacer contratación: ${candidate.displayName}`,
        body: `Pasa a ${STAGE[to].label}. La vacante puede volver a quedar en proceso. El motivo queda en el historial.`,
        label: 'Motivo',
        confirm: `Mover a ${STAGE[to].label}`,
        kind: 'text',
        destructive: true,
      });
      if (reason === null) return null;
    } else if (reversesDecision(candidate.stage, to)) {
      // PLAN D132 (audit E-9): reversing Apto, No apto or Descartado asks why, kept in the Historial.
      reason = await prompt(this.dialog, {
        title: `Cambiar la decisión: ${candidate.displayName}`,
        body: reverseBody(candidate.stage, to, candidate.clientTransferAuthorized),
        label: 'Motivo',
        confirm: `Mover a ${STAGE[to].label}`,
        kind: 'text',
      });
      if (reason === null) return null;
    }
    let closeOthers = false;
    if (to === 'hired') {
      // Warn, never block (owner, 2026-11-25): a hire may go ahead with documents still to come.
      const [docs, others] = await Promise.all([
        this.candidates.hireDocumentWarning(candidate.id).catch(() => ({ missing: [], unreviewed: [] })),
        this.candidates.listOtherApplications(candidate.id).catch(() => []),
      ]);
      const warning = hireWarning(docs.missing, docs.unreviewed);
      // PLAN D150: the fecha de ingreso starts empty; PLAN D148: the other open applications may be closed.
      const choice = await hire(this.dialog, {
        name: candidate.displayName,
        body: `La vacante suma un contratado; al llegar a las solicitadas queda Cubierta.${warning}${privacy ? ` ${privacy}` : ''}`,
        others: closable(others),
        capturedAt: candidate.capturedAt,
      });
      if (choice === null) return null;
      hiredAt = choice.hiredAt;
      closeOthers = choice.closeOthers;
    }
    try {
      const result = await this.candidates.move(candidate.id, to, reason, hiredAt, reasonId, closeOthers);
      const done =
        to === 'hired'
          ? `${result.openingName}: ${result.hired} de ${result.headcountRequested} cubiertas`
          : `${candidate.displayName} → ${STAGE[to].label}`;
      // PLAN D129: a warning, never a block — the move is already saved. PLAN D134: and whether the candidate was emailed.
      const emailed = result.emailedTo ? ` Le enviamos un correo a ${result.emailedTo}.` : '';
      const calledOff =
        cancelledInterviewsText(Number(result.interviewsCancelled ?? 0)) + othersClosedText(Number(result.otherApplicationsClosed ?? 0));
      this.snack.open(`${done}.${emailed}${calledOff}${privacy ? ` ${privacy}` : ''}`, undefined,
        { duration: privacy || emailed || calledOff ? 10000 : 5000 });
      if (to === 'interview') await this.scheduleAfterMove(candidate);
      return result;
    } catch (e) {
      this.snack.open(apiMessage(e, 'No se pudo mover al candidato.'), undefined, { duration: 6000 });
      return null;
    }
  }

  /**
   * PLAN D142 (audit R-6): after a move to Entrevista, «Programar entrevista» opens with the entrevistador and the client's site
   * filled in. Closing it keeps the move and warns, with «Programar» to open it again. Review round 1: a panel closed by a
   * navigation (Back, a link: the route guard closes it) says nothing, and «Programar» only reopens it on the same page.
   */
  private async scheduleAfterMove(candidate: { id: string; displayName: string }): Promise<void> {
    const interviews = await this.candidates.listInterviews(candidate.id).catch(() => [] as InterviewDto[]);
    if (!needsInterview(interviews)) return;
    const offer = () => {
      let navigated = false;
      const navigation = this.router.events
        .pipe(filter((e) => e instanceof NavigationStart))
        .subscribe(() => (navigated = true));
      this.openInterviewPanel(candidate).subscribe((saved) => {
        navigation.unsubscribe();
        if (saved || navigated) return;
        const page = this.router.url;
        this.snack
          .open(noInterviewWarning(candidate.displayName), 'Programar', { duration: 10000 })
          .onAction()
          .subscribe(() => {
            if (this.router.url === page) offer();
          });
      });
    };
    offer();
  }

  /** «Programar entrevista» as a side panel; emits the saved interview, or nothing when closed without saving. */
  protected openInterviewPanel(candidate: { id: string; displayName: string }): Observable<InterviewDto | undefined> {
    return openSidePanel<InterviewPanel, InterviewPanelData, InterviewDto>(this.dialog, InterviewPanel, {
      candidateId: candidate.id,
      candidateName: candidate.displayName,
      interview: null,
    }).afterClosed();
  }
}

import { inject, Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { apiMessage } from '@platform/api-client';
import { openSidePanel } from '@platform/ui';
import type { InterviewDto } from '../data/api-types';
import { OUTCOME, type CandidateStage, type InterviewOutcome } from '../data/recruiting-labels';
import { choose } from '../openings/prompt-dialog';
import { CandidatesRepository } from '../data/recruiting-repositories';
import { InterviewPanel, type InterviewPanelData } from './interview-panel';
import { StageMove } from './stage-move';

export type NextStep = 'suitable' | 'not_suitable' | 'reschedule' | 'discarded';

export interface NextStepQuestion {
  readonly title: string;
  readonly body: string;
  readonly choices: readonly { value: NextStep; label: string; destructive?: boolean }[];
}

/** The motivo a «Descartar» after a no-show starts with (PLAN D142). */
export const NO_SHOW_REASON = 'No se presentó a la entrevista.';

/**
 * PLAN D142 (audit R-6): what recording a result proposes. «Asistió» → Apto or No apto while the candidate is still before a
 * decision; «No se presentó» → Reprogramar or Descartar while the application is open. Null when there is nothing to propose
 * (the result did not change, or the candidate already moved on).
 */
export function nextStepAfterResult(
  name: string,
  before: InterviewOutcome | null,
  after: InterviewOutcome,
  stage: CandidateStage,
): NextStepQuestion | null {
  if (before === after) return null;
  if (after === 'attended' && (stage === 'new' || stage === 'contacted' || stage === 'interview')) {
    return {
      title: `${name} asistió. ¿Lo mueves a Apto o No apto?`,
      body: 'Apto lo presenta al cliente; No apto pide un motivo.',
      choices: [
        { value: 'suitable', label: 'Mover a Apto' },
        { value: 'not_suitable', label: 'Mover a No apto' },
      ],
    };
  }
  if (after === 'no_show' && stage !== 'hired' && stage !== 'not_suitable' && stage !== 'discarded') {
    return {
      title: `${name} no se presentó. ¿Reprogramas o lo descartas?`,
      body: 'Reprogramar abre una entrevista nueva con el mismo entrevistador y lugar.',
      choices: [
        { value: 'reschedule', label: 'Reprogramar' },
        { value: 'discarded', label: 'Descartar', destructive: true },
      ],
    };
  }
  return null;
}

export interface FlowCandidate {
  readonly id: string;
  readonly displayName: string;
  readonly stage: CandidateStage;
  readonly clientTransferAuthorized?: boolean;
}

/** «Programar entrevista» / «Marcar resultado» on the candidate profile, chained to the next stage (PLAN D142). */
@Injectable({ providedIn: 'root' })
export class InterviewFlow {
  private readonly dialog = inject(MatDialog);
  private readonly stageMove = inject(StageMove);
  private readonly candidates = inject(CandidatesRepository);
  private readonly snack = inject(MatSnackBar);

  /**
   * UX inspection T3 (PLAN D155): «Asistió» / «No se presentó» straight from Mi día. The interview is saved as it is with the new
   * result, then the same next step as from the panel is proposed (Apto / No apto, Reprogramar / Descartar).
   */
  async recordResult(candidateId: string, interviewId: string, outcome: 'attended' | 'no_show'): Promise<void> {
    try {
      const [detail, interviews] = await Promise.all([
        this.candidates.get(candidateId),
        this.candidates.listInterviews(candidateId),
      ]);
      const i = interviews.find((x) => x.id === interviewId);
      if (!i) {
        this.snack.open('La entrevista ya no existe.', undefined, { duration: 5000 });
        return;
      }
      // Someone recorded it meanwhile (a stale Mi día): say so instead of overwriting their result (review round 2).
      if (i.outcome !== 'pending') {
        this.snack.open(`La entrevista ya tiene resultado: ${OUTCOME[i.outcome]}.`, undefined, { duration: 6000 });
        return;
      }
      const saved = await this.candidates.saveInterview(candidateId, i.id, {
        scheduledAt: i.scheduledAt,
        interviewerId: i.withClient ? null : (i.interviewerId ?? null),
        withClient: i.withClient,
        clientContactId: i.withClient ? (i.clientContactId ?? null) : null,
        location: i.location ?? null,
        outcome,
        notes: i.notes ?? null,
      });
      this.snack.open(outcome === 'attended' ? 'Marcada: asistió.' : 'Marcada: no se presentó.', undefined, { duration: 4000 });
      const candidate = {
        id: detail.id,
        displayName: detail.displayName,
        stage: detail.stage,
        clientTransferAuthorized: detail.clientTransferAuthorized,
      };
      await this.propose(candidate, i.outcome, saved);
    } catch (e) {
      this.snack.open(apiMessage(e, 'No se pudo guardar el resultado.'), undefined, { duration: 6000 });
    }
  }

  /** Opens the panel (new or edit; `copyOf` for a reschedule) and, after a new result, proposes the next step. */
  open(candidate: FlowCandidate, interview: InterviewDto | null, copyOf: InterviewDto | null = null): void {
    openSidePanel<InterviewPanel, InterviewPanelData, InterviewDto>(this.dialog, InterviewPanel, {
      candidateId: candidate.id,
      candidateName: candidate.displayName,
      interview,
      copyOf,
    })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) void this.propose(candidate, interview?.outcome ?? null, saved);
      });
  }

  private async propose(candidate: FlowCandidate, before: InterviewOutcome | null, saved: InterviewDto): Promise<void> {
    const question = nextStepAfterResult(candidate.displayName, before, saved.outcome, candidate.stage);
    if (!question) return;
    const step = await choose(this.dialog, question);
    switch (step) {
      case 'suitable':
      case 'not_suitable':
        await this.stageMove.move(candidate, step);
        return;
      case 'discarded':
        await this.stageMove.move(candidate, 'discarded', { suggestedReason: NO_SHOW_REASON });
        return;
      case 'reschedule':
        this.open(candidate, null, saved);
        return;
      default:
        return;
    }
  }
}

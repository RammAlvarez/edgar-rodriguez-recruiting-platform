import { inject, Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { openSidePanel } from '@platform/ui';
import type { InterviewDto } from '../data/api-types';
import type { CandidateStage, InterviewOutcome } from '../data/recruiting-labels';
import { choose } from '../openings/prompt-dialog';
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

import { CdkDrag, type CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, type ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuContent, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatTooltip } from '@angular/material/tooltip';
import { MatDialog } from '@angular/material/dialog';
import { openCandidatePeek } from '../candidates/candidate-detail';
import type { CandidateListItemDto } from '../data/api-types';
import { STAGE, STAGES, type CandidateStage } from '../data/recruiting-labels';
import { pendingAuthorization, StageMove } from '../candidates/stage-move';
import { daysSince } from '../data/work-queue';
import { stageAge } from '../my-day/my-day';
import { CLIENT_RESPONSE } from '@platform/shared';

/** PLAN D143: the open stages get a column each; No apto and Descartado share «Cerrados». */
export const OPEN_STAGES: readonly CandidateStage[] = ['new', 'contacted', 'interview', 'suitable', 'hired'];
export const CLOSED_STAGES: readonly CandidateStage[] = ['not_suitable', 'discarded'];

/** Where a stage sits on the board's grid: open columns span its height; the two closed ones stack under «Cerrados». */
export function kanbanPlace(stage: CandidateStage): { column: string; row: string } {
  const open = OPEN_STAGES.indexOf(stage);
  if (open >= 0) return { column: String(open + 1), row: '1 / -1' };
  return { column: '6', row: String(CLOSED_STAGES.indexOf(stage) + 2) };
}

/** «Contactado, 1 candidato» / «Nuevo, sin candidatos»: a column's accessible name (audit E-15). */
export function columnAriaLabel(stage: CandidateStage, count: number): string {
  const n = count === 0 ? 'sin candidatos' : count === 1 ? '1 candidato' : `${count} candidatos`;
  return `${STAGE[stage].label}, ${n}`;
}

/** The stages «Mover a…» offers: every other one (leaving Contratado is the Administrador's, checked by the caller). */
export function moveTargets(from: CandidateStage): CandidateStage[] {
  return STAGES.filter((s) => s !== from);
}

/**
 * The vacante's Pipeline (SPEC §4.2): one column per open etapa and «Cerrados» for No apto and Descartado (PLAN D143), cards
 * dragged between them or moved with «Mover a…» from the keyboard. A move asks what the stage needs (motivo, fecha de ingreso;
 * Entrevista opens «Programar entrevista», D140) and moves the card only when the API accepts; counters follow the live query.
 */
@Component({
  selector: 'app-kanban',
  imports: [CdkDropListGroup, CdkDropList, CdkDrag, MatButton, MatIconButton, MatIcon, MatTooltip, MatMenu, MatMenuContent, MatMenuItem, MatMenuTrigger],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- PLAN D143 (audit R-15): five open columns and «Cerrados» fit 1280 px; on a narrower screen the board scrolls inside its
         frame, with arrows and a fade on the side that has more. -->
    <div class="board" [class.more-left]="moreLeft()" [class.more-right]="moreRight()">
    @if (moreLeft()) {
      <button matIconButton type="button" class="scroll left" (click)="scrollBy(-1)" matTooltip="Etapas anteriores" aria-label="Etapas anteriores">
        <mat-icon fontSet="material-symbols-outlined">chevron_left</mat-icon>
      </button>
    }
    @if (moreRight()) {
      <button matIconButton type="button" class="scroll right" (click)="scrollBy(1)" matTooltip="Más etapas" aria-label="Más etapas">
        <mat-icon fontSet="material-symbols-outlined">chevron_right</mat-icon>
      </button>
    }
    <div #scroller class="kanban" cdkDropListGroup (scroll)="measure()">
      <!-- «Cerrados» (PLAN D143): No apto and Descartado share the last, narrower column; each stays its own drop zone and
           «Ver» shows their cards in place. -->
      <div class="closed-title" role="heading" aria-level="3">
        <span>Cerrados</span>
        <button matButton type="button" class="toggle" (click)="showClosed.set(!showClosed())" [attr.aria-expanded]="showClosed()"
                [attr.aria-label]="(showClosed() ? 'Ocultar' : 'Ver') + ' los cerrados, ' + closedCount()">
          {{ showClosed() ? 'Ocultar' : 'Ver' }} ({{ closedCount() }})
        </button>
      </div>
      @for (stage of lanes; track stage) {
        <div class="kanban-column" [class.slot]="isClosed(stage)" [class.open]="isClosed(stage) && showClosed()"
             [style.grid-column]="place(stage).column" [style.grid-row]="place(stage).row"
             cdkDropList [id]="stage" [cdkDropListData]="stage" [cdkDropListDisabled]="!canMove()"
             (cdkDropListDropped)="drop($event)" role="list" [attr.aria-label]="columnLabel(stage)">
          <div class="column-title">
            <span>{{ label[stage].label }}</span><span class="muted">{{ byStage()[stage].length }}</span>
          </div>
          @if (!isClosed(stage) || showClosed()) {
            @for (c of byStage()[stage]; track c.id) {
              <div class="kanban-card" cdkDrag [cdkDragData]="c" [cdkDragDisabled]="!canMove() || busy() === c.id || !stageMove.canLeave(c.stage)"
                   tabindex="0" role="listitem" [attr.aria-label]="cardLabel(c)" (keydown.enter)="open(c)" (dblclick)="open(c)">
                <div class="card-head">
                  <div class="name">{{ c.displayName }}</div>
                  <!-- PLAN D143 (audit E-15): the keyboard way to move a card, and no accidental drop at the edge. -->
                  @if (canMove() && stageMove.canLeave(c.stage)) {
                    <button matIconButton type="button" class="move" [matMenuTriggerFor]="moveMenu" [matMenuTriggerData]="{ c: c }"
                            [disabled]="busy() === c.id" [attr.aria-label]="'Mover a… ' + c.displayName" matTooltip="Mover a…"
                            (keydown.enter)="$event.stopPropagation()" (click)="$event.stopPropagation()">
                      <mat-icon fontSet="material-symbols-outlined">more_vert</mat-icon>
                    </button>
                  }
                </div>
                <div class="muted">{{ c.source ?? '—' }} · {{ age(c) }}</div>
                @if (pendingAuthorization(c)) {
                  <span class="pill negative consent" matTooltip="El cliente verá solo sus iniciales hasta que el candidato lo autorice.">Pendiente de autorización</span>
                }
                <!-- PLAN D145: the client's answer from the portal. -->
                @if (c.clientResponse; as r) {
                  <span class="pill consent" [class]="response[r].tone">{{ response[r].staff }}</span>
                }
                <div class="card-actions">
                  <button matButton type="button" (click)="open(c)">Ver perfil</button>
                </div>
              </div>
            }
          } @else {
            <span class="drop-hint muted">Suelta aquí</span>
          }
        </div>
      }
    </div>
    </div>

    <mat-menu #moveMenu="matMenu">
      <ng-template matMenuContent let-c="c">
        @for (to of targets(c); track to) {
          <button mat-menu-item type="button" (click)="moveTo(c, to)">Mover a {{ label[to].label }}</button>
        }
      </ng-template>
    </mat-menu>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .board {
      position: relative;
    }
    .kanban {
      grid-auto-columns: unset;
      grid-auto-flow: row;
      grid-template-columns: repeat(5, minmax(148px, 1fr)) minmax(136px, 0.8fr);
      grid-template-rows: auto auto 1fr;
      gap: 10px;
      scrollbar-width: thin;
      scrollbar-color: var(--mat-sys-outline) transparent;
    }
    .kanban-column {
      min-width: 0;
    }
    .closed-title {
      grid-column: 6;
      grid-row: 1;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font: var(--mat-sys-title-small);
      padding: 4px 4px 0;
      .toggle {
        min-width: 0;
        padding: 0 8px;
      }
    }
    .kanban-column.slot {
      align-self: start;
      min-height: 72px;
      padding: 6px;
      border: 1px dashed var(--mat-sys-outline-variant);
      &.open {
        min-height: 120px;
      }
      .column-title {
        font: var(--mat-sys-label-large);
      }
    }
    .drop-hint {
      font: var(--mat-sys-body-small);
      text-align: center;
    }
    .kanban-card {
      padding: 8px 10px;
      .name {
        overflow-wrap: anywhere;
      }
    }
    .card-head {
      display: flex;
      align-items: flex-start;
      gap: 4px;
      .name {
        flex: 1;
        min-width: 0;
      }
      .move {
        flex: none;
        margin: -8px -8px 0 0;
      }
    }
    .board::before,
    .board::after {
      content: '';
      position: absolute;
      top: 0;
      bottom: 8px;
      width: 48px;
      pointer-events: none;
      opacity: 0;
      transition: opacity 150ms;
      z-index: 1;
    }
    .board::before {
      left: 0;
      background: linear-gradient(to right, var(--mat-sys-surface), transparent);
    }
    .board::after {
      right: 0;
      background: linear-gradient(to left, var(--mat-sys-surface), transparent);
    }
    .board.more-left::before,
    .board.more-right::after {
      opacity: 1;
    }
    .scroll {
      position: absolute;
      top: 4px;
      z-index: 2;
      background: var(--mat-sys-surface-container-high);
      box-shadow: var(--mat-sys-level1);
      &.left {
        left: 4px;
      }
      &.right {
        right: 4px;
      }
    }
    .consent {
      display: inline-block;
      margin-top: 4px;
    }
    .card-actions {
      display: flex;
      flex-wrap: wrap;
      margin: 4px -8px -6px;
    }
  `,
})
export class Kanban {
  readonly candidates = input.required<readonly CandidateListItemDto[]>();
  readonly canMove = input(true);
  /** Which side the profile opens for: candidatos or mis-candidatos. */
  readonly candidateBase = input('/candidatos');
  readonly moved = output<void>();

  readonly stageMove = inject(StageMove);
  readonly pendingAuthorization = pendingAuthorization;
  readonly response = CLIENT_RESPONSE;
  private readonly dialog = inject(MatDialog);
  readonly lanes = [...OPEN_STAGES, ...CLOSED_STAGES];
  readonly showClosed = signal(false);
  readonly label = STAGE;
  readonly busy = signal<string | null>(null);
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  readonly moreLeft = signal(false);
  readonly moreRight = signal(false);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      this.measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(this.scroller().nativeElement);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  /** Which sides of the board have columns out of sight. */
  measure(): void {
    const el = this.scroller().nativeElement;
    this.moreLeft.set(el.scrollLeft > 1);
    this.moreRight.set(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }

  /** About two columns at a time. */
  scrollBy(direction: 1 | -1): void {
    const el = this.scroller().nativeElement;
    el.scrollBy({ left: direction * Math.max(200, el.clientWidth * 0.6), behavior: 'smooth' });
  }

  readonly byStage = computed(() => {
    const groups = Object.fromEntries(STAGES.map((s) => [s, [] as CandidateListItemDto[]])) as Record<CandidateStage, CandidateListItemDto[]>;
    for (const c of this.candidates()) groups[c.stage].push(c);
    return groups;
  });

  isClosed(stage: CandidateStage): boolean {
    return CLOSED_STAGES.includes(stage);
  }

  place(stage: CandidateStage): { column: string; row: string } {
    return kanbanPlace(stage);
  }

  readonly closedCount = computed(() => CLOSED_STAGES.reduce((n, s) => n + this.byStage()[s].length, 0));

  columnLabel(stage: CandidateStage): string {
    return columnAriaLabel(stage, this.byStage()[stage].length);
  }

  /** «Nombre, Etapa, en esta etapa 3 d» for screen readers. */
  cardLabel(c: CandidateListItemDto): string {
    return [c.displayName, STAGE[c.stage].label, this.age(c)].filter(Boolean).join(', ');
  }

  /** «en esta etapa N d» (stage age, PLAN D142); the days in process when the stage date is unknown. */
  age(c: CandidateListItemDto): string {
    return stageAge(daysSince(c.stageSince) ?? c.daysInProcess);
  }

  targets(c: CandidateListItemDto): CandidateStage[] {
    return moveTargets(c.stage);
  }

  async drop(e: CdkDragDrop<CandidateStage, CandidateStage, CandidateListItemDto>): Promise<void> {
    if (e.previousContainer === e.container) return;
    await this.moveTo(e.item.data, e.container.data);
  }

  async moveTo(c: CandidateListItemDto, to: CandidateStage): Promise<void> {
    if (c.stage === to) return;
    this.busy.set(c.id);
    try {
      if (await this.stageMove.move(c, to)) this.moved.emit();
    } finally {
      this.busy.set(null);
    }
  }

  open(c: CandidateListItemDto): void {
    openCandidatePeek(this.dialog, { candidateId: c.id, workspace: this.candidateBase() === '/mis-candidatos' });
  }
}

import { CdkDrag, type CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, type ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import type { CandidateListItemDto } from '../data/api-types';
import { SOURCE, STAGE, STAGES, type CandidateStage } from '../data/recruiting-labels';
import { pendingAuthorization, StageMove } from '../candidates/stage-move';
import { DaysPipe } from '../data/days';

/**
 * The vacante's Pipeline (SPEC §4.2): one column per etapa, cards dragged between them. A drop asks what the stage needs
 * (motivo, fecha de ingreso) and moves the card only when the API accepts; counters follow the live query.
 */
@Component({
  selector: 'app-kanban',
  imports: [DaysPipe, CdkDropListGroup, CdkDropList, CdkDrag, MatButton, MatIconButton, MatIcon, MatTooltip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Seven columns do not fit at 1280 px: the board scrolls inside its own frame, with arrows and a fade on the side that
         has more (UX inspection 2026-12-19: «Apto» and «Contratado» were out of sight behind an overlay scrollbar). -->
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
      @for (stage of stages; track stage) {
        <div class="kanban-column" cdkDropList [id]="stage" [cdkDropListData]="stage" [cdkDropListDisabled]="!canMove()"
             (cdkDropListDropped)="drop($event)">
          <div class="column-title">
            <span>{{ label[stage].label }}</span><span class="muted">{{ byStage()[stage].length }}</span>
          </div>
          @for (c of byStage()[stage]; track c.id) {
            <div class="kanban-card" cdkDrag [cdkDragData]="c" [cdkDragDisabled]="!canMove() || busy() === c.id || !stageMove.canLeave(c.stage)"
                 tabindex="0" (keydown.enter)="open(c)" (dblclick)="open(c)">
              <div class="name">{{ c.displayName }}</div>
              <div class="muted">{{ source[c.source!] ?? '—' }} · {{ c.daysInProcess | days: 'short' }}</div>
              @if (pendingAuthorization(c)) {
                <span class="pill negative consent" matTooltip="El cliente verá solo sus iniciales hasta que el candidato lo autorice.">Pendiente de autorización</span>
              }
              <div class="card-actions">
                <button matButton type="button" (click)="open(c)">Ver perfil</button>
              </div>
            </div>
          }
        </div>
      }
    </div>
    </div>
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
      grid-auto-columns: minmax(200px, 1fr);
      scrollbar-width: thin;
      scrollbar-color: var(--mat-sys-outline) transparent;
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
  /** Base route of the candidate detail (candidatos or mis-candidatos). */
  readonly candidateBase = input('/candidatos');
  readonly moved = output<void>();

  readonly stageMove = inject(StageMove);
  readonly pendingAuthorization = pendingAuthorization;
  private readonly router = inject(Router);
  readonly stages = STAGES;
  readonly label = STAGE;
  readonly source = SOURCE;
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

  async drop(e: CdkDragDrop<CandidateStage, CandidateStage, CandidateListItemDto>): Promise<void> {
    const to = e.container.data;
    const c = e.item.data;
    if (e.previousContainer === e.container || c.stage === to) return;
    this.busy.set(c.id);
    try {
      if (await this.stageMove.move(c, to)) this.moved.emit();
    } finally {
      this.busy.set(null);
    }
  }

  open(c: CandidateListItemDto): void {
    void this.router.navigate([this.candidateBase(), c.id]);
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { MatSortModule } from '@angular/material/sort';
import { Pager, type SortValue, UiPager } from '@platform/ui';
import { DateKeyPipe, TimestampPipe } from '@platform/ui/pipes';
import type {
  ClientOpeningsReportDto,
  OpenOpeningsReportDto,
  RecruiterPerformanceReportDto,
  SourcesReportDto,
  StageFunnelReportDto,
  SummaryMetricsDto,
  SummaryReportDto,
} from '../data/api-types';
import { PRIORITY, STAGE } from '../data/recruiting-labels';
import { daysText, daysValue } from '../data/days';
import { count, delta, percent } from './report-format';

/** Shared table look of the six bodies (dense, numbers right-aligned, group and total rows shaded). */
const TABLE_STYLES = `
  table {
    border-collapse: collapse;
    font: var(--mat-sys-body-small);
  }
  th,
  td {
    padding: 8px 12px;
    border-bottom: 1px solid var(--mat-sys-outline-variant);
    text-align: left;
    vertical-align: top;
  }
  th.num,
  td.num {
    white-space: nowrap;
  }
  th {
    font: var(--mat-sys-label-medium);
    color: var(--mat-sys-on-surface-variant);
  }
  tbody tr:last-child td {
    border-bottom: 0;
  }
  tr.group td,
  tr.total td {
    background: var(--mat-sys-surface-container);
    font-weight: 500;
  }
  .nowrap {
    white-space: nowrap;
  }
`;

/**
 * UX inspection A14 (PLAN D156): capturados, presentados and contratados of every row, and contratados ÷ presentados truncated
 * to whole points like the API's (D42).
 */
export function performanceTotals(r: Pick<RecruiterPerformanceReportDto, 'recruiters'>): {
  captured: number;
  presented: number;
  hired: number;
  conversion: string | null;
} {
  let captured = 0;
  let presented = 0;
  let hired = 0;
  for (const g of r.recruiters)
    for (const o of g.openings) {
      captured += Number(o.captured);
      presented += Number(o.presented);
      hired += Number(o.hired);
    }
  return { captured, presented, hired, conversion: presented ? String(Math.trunc((hired / presented) * 100) / 100) : null };
}

/** Days read «Menos de 1 día» under one day, never «0» or «0.0» (UX inspection 2026-12-19). */
const FORMAT = { percent, average: daysValue, count, days: daysValue, daysText };

/** 1 · Rendimiento por reclutador: a total row per recruiter, then her vacantes (click opens the vacante). */
@Component({
  selector: 'app-report-recruiter-performance',
  imports: [DateKeyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="table-card sticky-first">
      <table>
        <thead>
          <tr>
            <!-- UX inspection A14 (PLAN D156): the vacante already names cliente and puesto (the export keeps both columns). -->
            <th>Reclutador / vacante</th><th>Asignada</th><th class="num">Capturados</th>
            <th class="num">Presentados (Apto)</th><th class="num">Contratados</th><th class="num">Conversión</th><th class="num">Días para cubrir</th>
          </tr>
        </thead>
        <tbody>
          @for (g of data().recruiters; track g.recruiterId) {
            <tr class="group">
              <th scope="rowgroup" class="recruiter">
                <span class="muted kind">Reclutador</span>{{ g.recruiterName }}
              </th>
              <td colspan="6">
                <span class="facts">
                  <span><strong>{{ g.assigned }}</strong> {{ +g.assigned === 1 ? 'vacante asignada' : 'vacantes asignadas' }}</span>
                  <span><strong>{{ g.filled }}</strong> {{ +g.filled === 1 ? 'cubierta' : 'cubiertas' }}</span>
                  <!-- Not «conversión» (contratados / presentados): this is vacantes cubiertas / asignadas. -->
                  <span><strong>{{ f.percent(g.effectiveness) }}</strong> de sus vacantes cubiertas</span>
                  <span><strong>{{ f.daysText(g.avgDaysToFill) }}</strong> en promedio para cubrir</span>
                </span>
              </td>
            </tr>
            @for (o of g.openings; track o.openingId) {
              <tr class="clickable" [class.support]="!o.isLead" (click)="open(o.openingId)">
                <td class="opening">
                  {{ o.openingName }}
                  <!-- UX inspection A14: a vacante where she only supports reads as such, not as poor results. -->
                  <span class="pill small" [class.primary]="o.isLead">{{ o.isLead ? 'Líder' : 'Apoyo' }}</span>
                </td>
                <td class="nowrap">{{ o.assignedAt | dateKey }}</td>
                <td class="num">{{ o.captured }}</td>
                <td class="num">{{ o.presented }}</td>
                <td class="num">{{ o.hired }}</td>
                <td class="num">{{ f.percent(o.conversion) }}</td>
                <td class="num">{{ f.days(o.daysToFill) }}</td>
              </tr>
            }
          } @empty {
            <tr class="empty-row"><td colspan="7">Sin vacantes asignadas en el rango.</td></tr>
          }
          @if (data().recruiters.length) {
            @let t = totals();
            <tr class="total">
              <th scope="row" colspan="2">Total del periodo</th>
              <td class="num">{{ t.captured }}</td>
              <td class="num">{{ t.presented }}</td>
              <td class="num">{{ t.hired }}</td>
              <td class="num">{{ f.percent(t.conversion) }}</td>
              <td class="num"></td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: [
    TABLE_STYLES,
    `tr.support td { color: var(--mat-sys-on-surface-variant); }
     .pill.small { margin-left: 6px; }
     .facts { display: flex; flex-wrap: wrap; gap: 4px 24px; font-weight: 400; color: var(--mat-sys-on-surface-variant); }
     .facts strong { color: var(--mat-sys-on-surface); }
     tr.group th.recruiter { background: var(--mat-sys-surface-container); color: var(--mat-sys-on-surface); font: var(--mat-sys-label-large); }
     .kind { display: block; font: var(--mat-sys-label-small); }
     td.opening { padding-left: 24px; }`,
  ],
})
export class RecruiterPerformanceBody {
  readonly data = input.required<RecruiterPerformanceReportDto>();
  readonly f = FORMAT;
  /** UX inspection A14: the period's sums (each application counts once: for the recruiter who owns it). */
  readonly totals = computed(() => performanceTotals(this.data()));
  private readonly router = inject(Router);

  open(id: string): void {
    void this.router.navigate(['/vacantes', id]);
  }
}

interface Indicator {
  label: string;
  pick: (m: SummaryMetricsDto) => number | string | null;
  kind: 'count' | 'rate' | 'average';
}

const INDICATORS: readonly Indicator[] = [
  { label: 'Vacantes registradas', pick: (m) => m.openings, kind: 'count' },
  { label: 'Abiertas', pick: (m) => m.open, kind: 'count' },
  { label: 'En proceso', pick: (m) => m.inProgress, kind: 'count' },
  { label: 'Cubiertas', pick: (m) => m.filled, kind: 'count' },
  { label: 'Canceladas', pick: (m) => m.cancelled, kind: 'count' },
  { label: 'Pausadas', pick: (m) => m.paused, kind: 'count' },
  { label: 'Capturados', pick: (m) => m.candidates, kind: 'count' },
  { label: 'Presentados (Apto)', pick: (m) => m.presented, kind: 'count' },
  { label: 'Contratados', pick: (m) => m.hired, kind: 'count' },
  { label: 'Conversión', pick: (m) => m.conversion, kind: 'rate' },
  { label: 'Días promedio de cobertura', pick: (m) => m.avgDaysToFill, kind: 'average' },
];

function shown(value: number | string | null, kind: Indicator['kind']): string {
  return kind === 'rate' ? percent(value as string | null) : kind === 'average' ? daysValue(value as string | null) : count(value);
}

/** 2 · Resumen: tiles with the Δ against the previous equal range, and the same indicators per client. */
@Component({
  selector: 'app-report-summary',
  imports: [DateKeyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="kpis">
      @for (t of tiles(); track t.label) {
        <div class="kpi">
          <div class="label">{{ t.label }}</div>
          <div class="value">{{ t.value }}</div>
          <div class="delta" [class]="t.tone">{{ t.delta }}</div>
        </div>
      }
    </div>
    <p class="muted note">Comparado con el periodo anterior de igual duración: {{ data().previousFrom | dateKey }} – {{ data().previousTo | dateKey }}</p>
    <div class="table-card sticky-first">
      <table>
        <thead>
          <tr>
            <th>Cliente</th>
            @for (i of indicators; track i.label) {
              <th class="num">{{ i.label }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (c of data().clients; track c.clientId) {
            <tr>
              <td>{{ c.clientName }}</td>
              @for (i of indicators; track i.label) {
                <td class="num">{{ cell(c.metrics, i) }}</td>
              }
            </tr>
          } @empty {
            <tr class="empty-row"><td [attr.colspan]="indicators.length + 1">Sin vacantes registradas en el rango.</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: [
    TABLE_STYLES,
    `.delta { font: var(--mat-sys-label-small); color: var(--mat-sys-on-surface-variant); }
     .delta.up { color: var(--mat-sys-primary); }
     .delta.down { color: var(--mat-sys-error); }
     .note { margin: -8px 0 12px; font: var(--mat-sys-body-small); }`,
  ],
})
export class SummaryBody {
  readonly data = input.required<SummaryReportDto>();
  readonly indicators = INDICATORS;
  readonly tiles = computed(() =>
    INDICATORS.map((i) => {
      const d = delta(i.pick(this.data().current), i.pick(this.data().previous), i.kind);
      return { label: i.label, value: shown(i.pick(this.data().current), i.kind), delta: d.text, tone: d.tone };
    }),
  );

  cell(m: SummaryMetricsDto, i: Indicator): string {
    return shown(i.pick(m), i.kind);
  }
}

/** 3 · Vacantes abiertas y envejecimiento: oldest first, candidates per etapa, «Sin actividad N días». */
@Component({
  selector: 'app-report-open-openings',
  imports: [TimestampPipe, UiPager, MatSortModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="table-card sticky-first">
      <table matSort [matSortActive]="pager.sort().active" [matSortDirection]="pager.sort().direction" (matSortChange)="pager.sortChange($event)">
        <thead>
          <tr>
            <th mat-sort-header="name">Vacante</th><th mat-sort-header="client">Cliente</th><th mat-sort-header="position">Puesto</th><th mat-sort-header="priority">Prioridad</th><th mat-sort-header="hired">Solicitadas / Contratadas</th>
            <th class="num" mat-sort-header="days">Días abierta</th><th>Etapas</th><th mat-sort-header="last">Último movimiento</th><th mat-sort-header="lead">Reclutador</th><th></th>
          </tr>
        </thead>
        <tbody>
          @for (o of paged(); track o.openingId) {
            <tr class="clickable" (click)="open(o.openingId)">
              <td>{{ o.openingName }}</td>
              <td>{{ o.clientName }}</td>
              <td>{{ o.positionName }}</td>
              <td>{{ priority[o.priority] }}</td>
              <td>{{ o.hired }} de {{ o.requested }}</td>
              <td class="num"><strong>{{ f.days(o.daysOpen) }}</strong></td>
              <td>
                <span class="stages">
                  <span class="chip">{{ stage.new.label }} {{ o.new }}</span>
                  <span class="chip">{{ stage.contacted.label }} {{ o.contacted }}</span>
                  <span class="chip">{{ stage.interview.label }} {{ o.interview }}</span>
                  <span class="chip">{{ stage.suitable.label }} {{ o.suitable }}</span>
                </span>
              </td>
              <td class="nowrap">{{ o.lastActivityAt | timestamp }}</td>
              <td>{{ o.leadRecruiterName ?? 'Sin líder' }}</td>
              <td>
                @if (o.stale) {
                  <span class="pill negative nowrap">Sin actividad {{ o.idleDays }} días</span>
                }
              </td>
            </tr>
          } @empty {
            <tr class="empty-row"><td colspan="10">Sin vacantes abiertas con los filtros actuales.</td></tr>
          }
        </tbody>
      </table>
      <ui-pager [pager]="pager" [total]="data().openings.length" />
    </div>
    <p class="muted note">«Sin actividad» marca las vacantes con más de {{ data().staleAfterDays }} días sin movimiento.</p>
  `,
  styles: [
    TABLE_STYLES,
    `.stages { display: flex; gap: 4px; white-space: nowrap; }
     .chip { padding: 2px 8px; border-radius: 8px; background: var(--mat-sys-surface-container-highest); font: var(--mat-sys-label-small); }
     .note { margin-top: 8px; font: var(--mat-sys-body-small); }`,
  ],
})
export class OpenOpeningsBody {
  readonly data = input.required<OpenOpeningsReportDto>();
  readonly f = FORMAT;
  readonly priority = PRIORITY;
  readonly stage = STAGE;
  readonly sortBy: Record<string, (o: OpenOpeningsReportDto['openings'][number]) => SortValue> = {
    name: (o) => o.openingName,
    client: (o) => o.clientName,
    position: (o) => o.positionName,
    priority: (o) => o.priority === 'high' ? 0 : o.priority === 'medium' ? 1 : 2,
    hired: (o) => o.hired,
    days: (o) => o.daysOpen,
    last: (o) => o.lastActivityAt,
    lead: (o) => o.leadRecruiterName,
  };
  readonly pager = new Pager();
  readonly paged = computed(() => this.pager.slice(this.data().openings, this.sortBy));
  private readonly router = inject(Router);

  open(id: string): void {
    void this.router.navigate(['/vacantes', id]);
  }
}

/** 4 · Embudo por etapa: entries, moved on, lost and days per stage; the motivos of the losses beside it. */
@Component({
  selector: 'app-report-stage-funnel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="funnel">
      <div class="table-card grow">
        <table>
          <thead>
            <tr>
              <th>Etapa</th><th class="num">Entraron</th><th class="num">Pasaron a la siguiente</th><th class="num">Perdidos</th>
              <th class="num">% que avanza</th><th class="num">Días promedio en etapa</th>
            </tr>
          </thead>
          <tbody>
            @for (s of data().stages; track s.stage) {
              <tr>
                <td>{{ stage[s.stage].label }}</td>
                <td class="num">{{ s.entered }}</td>
                <td class="num">{{ f.count(s.advanced) }}</td>
                <td class="num" [class.lost]="+s.lost > 0">{{ s.lost }}</td>
                <td class="num">{{ f.percent(s.advanceRate) }}</td>
                <td class="num">{{ f.average(s.avgDaysInStage) }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <section class="losses">
        <h3>Motivos de pérdida</h3>
        <div class="table-card sticky-first">
          <table>
            <thead>
              <tr><th>Etapa / motivo</th><th class="num">Candidatos</th></tr>
            </thead>
            <tbody>
              @for (l of data().losses; track l.outcome) {
                <tr class="group"><td>{{ stage[l.outcome].label }}</td><td class="num">{{ l.count }}</td></tr>
                @for (r of l.reasons; track r.reason) {
                  <tr><td class="reason">{{ r.reason }}</td><td class="num">{{ r.count }}</td></tr>
                }
              }
              <!-- PLAN D145: the client's «No me interesa» from the portal, by motivo. -->
              <tr class="group"><td>No le interesó al cliente</td><td class="num">{{ data().clientDeclines.count }}</td></tr>
              @for (r of data().clientDeclines.reasons; track r.reason) {
                <tr><td class="reason">{{ r.reason }}</td><td class="num">{{ r.count }}</td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>
    <p class="muted note">
      Cuenta a cada candidato una vez por etapa: su primera entrada en el rango y el movimiento que le siguió.
    </p>
  `,
  styles: [
    TABLE_STYLES,
    `.funnel { display: flex; gap: 16px; align-items: flex-start; flex-wrap: wrap; }
     .grow { flex: 1 1 480px; min-width: 0; }
     .losses { flex: 0 1 340px; min-width: 0; }
     .losses table { width: 100%; }
     h3 { margin: 0 0 8px; font: var(--mat-sys-title-small); }
     .reason { padding-left: 28px; }
     .lost { color: var(--mat-sys-error); }
     .note { margin-top: 8px; font: var(--mat-sys-body-small); }`,
  ],
})
export class StageFunnelBody {
  readonly data = input.required<StageFunnelReportDto>();
  readonly stage = STAGE;
  readonly f = FORMAT;
}

/** 5 · Fuentes de reclutamiento, best conversion first. */
@Component({
  selector: 'app-report-sources',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="table-card sticky-first">
      <table>
        <thead>
          <tr>
            <th>Fuente</th><th class="num">Capturados</th><th class="num">Presentados (Apto)</th><th class="num">Contratados</th>
            <th class="num">Conversión</th><th class="num">Días promedio a contratación</th><th class="num">Días promedio al ingreso</th>
          </tr>
        </thead>
        <tbody>
          @for (s of data().sources; track s.source) {
            <tr>
              <td>{{ s.source ?? 'Sin fuente' }}</td>
              <td class="num">{{ s.candidates }}</td>
              <td class="num">{{ s.presented }}</td>
              <td class="num">{{ s.hired }}</td>
              <td class="num">
                <span class="bar-cell">
                  <span class="bar"><span [style.width.%]="width(s.conversion)"></span></span>
                  <span class="pct">{{ f.percent(s.conversion) }}</span>
                </span>
              </td>
              <td class="num">{{ f.average(s.avgDaysToHire) }}</td>
              <td class="num">{{ f.average(s.avgDaysToStart) }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: [
    TABLE_STYLES,
    `.bar-cell { display: inline-flex; align-items: center; gap: 8px; }
     .bar { width: 80px; height: 6px; border-radius: 3px; overflow: hidden; background: var(--mat-sys-surface-variant); }
     .bar span { display: block; height: 100%; background: var(--mat-sys-primary); }
     .pct { width: 40px; }`,
  ],
})
export class SourcesBody {
  readonly data = input.required<SourcesReportDto>();
  readonly f = FORMAT;

  width(conversion: string | null): number {
    return conversion == null ? 0 : Number(conversion) * 100;
  }
}

/** 6 · Vacantes por cliente with its total row. */
@Component({
  selector: 'app-report-client-openings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="table-card sticky-first">
      <table>
        <thead>
          <tr>
            <th>Cliente</th><th class="num">Vacantes</th><th class="num">Plazas solicitadas</th><th class="num">Contratados</th>
            <th class="num">Cobertura</th><th class="num">Canceladas</th><th class="num">Días promedio de cobertura</th>
            <th class="num">Candidatos capturados</th>
          </tr>
        </thead>
        <tbody>
          @for (c of rows(); track c.clientId ?? 'total') {
            <tr [class.total]="c.clientId === null">
              <td>{{ c.clientName }}</td>
              <td class="num">{{ c.openings }}</td>
              <td class="num">{{ c.headcountRequested }}</td>
              <td class="num">{{ c.hired }}</td>
              <td class="num">{{ f.percent(c.fillRate) }}</td>
              <td class="num">{{ c.cancelled }}</td>
              <td class="num">{{ f.average(c.avgDaysToFill) }}</td>
              <td class="num">{{ c.candidatesCaptured }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: [TABLE_STYLES],
})
export class ClientOpeningsBody {
  readonly data = input.required<ClientOpeningsReportDto>();
  readonly f = FORMAT;
  readonly rows = computed(() => [...this.data().clients, this.data().total]);
}

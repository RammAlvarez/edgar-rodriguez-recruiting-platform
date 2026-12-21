import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatTooltip } from '@angular/material/tooltip';
import type { components } from '@platform/shared';
import { type ChecklistAudience, documentStatusLabel, officialProofNote, plural, requiredDocuments } from './document-status';

type S = components['schemas'];
export type ChecklistItem = S['ChecklistItemDto'];
export type Checklist = S['DocumentChecklistDto'];
export type ChecklistDocument = S['PersonDocumentDto'];

/** The ring's % (review round 1): validated and unexpired for Reclutamiento (D114), delivered or validated for Nómina (D123). */
export function checklistPercent(
  list: Pick<Checklist, 'completeness' | 'deliveredCompleteness'>,
  basis: 'validated' | 'delivered',
): number {
  return Number(basis === 'delivered' ? list.deliveredCompleteness : list.completeness);
}

/**
 * The document checklist of a person (SPEC §3.2): one row per document of the template with its status pill, the
 * completeness ring (validated documents only, PLAN D114), upload, view and — for staff — Validar / Rechazar with who
 * decided and when (D116). Staff read «4 entregados · 1 validado»; the candidate reads «1 de 6 obligatorios validados» and
 * «En revisión» on a delivered row. Presentational: the parent calls the API and passes the checklist back in; `uploading`
 * is the document type being uploaded, with its progress.
 */
@Component({
  selector: 'ui-document-checklist',
  imports: [MatButton, MatIconButton, MatIcon, MatProgressBar, MatProgressSpinner, MatTooltip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let list = checklist();
    <div class="summary">
      <div class="ring">
        <mat-progress-spinner mode="determinate" [value]="percent()" diameter="56" strokeWidth="6"
          [attr.aria-label]="basis() === 'delivered' ? 'Documentos entregados' : 'Documentos validados'" />
        <span class="pct">{{ percentText() }}</span>
      </div>
      <div>
        @let n = counts();
        @if (audience() === 'candidate') {
          <div class="title">{{ n.validated }} de {{ n.required }} obligatorios validados</div>
          @if (n.delivered - n.validated > 0) {
            <div class="muted">{{ n.delivered - n.validated }} en revisión</div>
          }
        } @else {
          <div class="title">{{ plural(n.delivered, 'entregado') }} · {{ plural(n.validated, 'validado') }}</div>
          <div class="muted">de {{ n.required }} obligatorios</div>
        }
        @if (showTemplateName()) {
          <div class="muted">{{ list.templateName }}</div>
        }
      </div>
    </div>
    <div class="rows">
      @for (item of list.items; track item.documentTypeId) {
        <div class="row">
          <mat-icon fontSet="material-symbols-outlined" class="muted">description</mat-icon>
          <div class="grow">
            <div class="name">
              {{ item.nameEs }}
              @if (!item.isRequired) {
                <span class="muted">· opcional</span>
              }
            </div>
            @if (proofNote(item); as note) {
              <div class="muted">{{ note }}</div>
            }
            @if (item.current; as d) {
              <div class="muted">
                {{ d.originalFilename }}
                @if (d.expiresAt) { · {{ d.status === 'expired' ? 'venció' : 'vence' }} {{ formatDate(d.expiresAt) }} }
                @if (d.status === 'rejected' && d.rejectionReason) { · {{ d.rejectionReason }} }
              </div>
              @if (audience() === 'staff' && d.reviewedByName && d.validatedAt && (d.status === 'validated' || d.status === 'rejected')) {
                <div class="muted reviewed">
                  {{ d.status === 'validated' ? 'Validado' : 'Rechazado' }} por {{ d.reviewedByName }} · {{ formatInstant(d.validatedAt) }}
                </div>
              }
            }
            @if (uploading()?.documentTypeId === item.documentTypeId) {
              <mat-progress-bar mode="determinate" [value]="(uploading()?.progress ?? 0) * 100" />
            }
          </div>
          <span class="pill" [class]="statusOf(item).tone">{{ statusOf(item).label }}</span>
          <div class="row-actions">
            @if (item.current; as d) {
              <button matIconButton type="button" aria-label="Ver documento" matTooltip="Ver documento" (click)="view.emit(d)">
                <mat-icon fontSet="material-symbols-outlined">visibility</mat-icon>
              </button>
              @if (canReview() && d.status !== 'validated') {
                <button matButton type="button" (click)="validate.emit(item)">Validar</button>
              }
              @if (canReview() && d.status !== 'rejected') {
                <button matButton type="button" class="destructive" (click)="reject.emit(item)">Rechazar</button>
              }
            }
            @if (canUpload()) {
              <label class="upload">
                <input type="file" accept="application/pdf,image/jpeg,image/png" [disabled]="!!uploading()"
                       (change)="pick(item, $event)" />
                <span>{{ item.current ? replaceLabel() : uploadLabel() }}</span>
              </label>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    .summary {
      display: flex;
      align-items: center;
      gap: 16px;
      margin: 16px 0;
      .title {
        font: var(--mat-sys-title-small);
      }
    }
    .ring {
      position: relative;
      width: 56px;
      height: 56px;
      .pct {
        position: absolute;
        inset: 0;
        display: grid;
        place-items: center;
        font: var(--mat-sys-label-medium);
      }
    }
    .rows {
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 12px;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
      padding: 10px 12px;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
      &:last-child {
        border-bottom: 0;
      }
      .grow {
        flex: 1;
        min-width: 160px;
      }
      .name {
        font-weight: 500;
      }
    }
    .row-actions {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .upload {
      position: relative;
      display: inline-flex;
      align-items: center;
      height: 36px;
      padding: 0 12px;
      border: 1px solid var(--mat-sys-outline);
      border-radius: 18px;
      color: var(--mat-sys-primary);
      font: var(--mat-sys-label-large);
      cursor: pointer;
      &:focus-within {
        outline: 2px solid var(--mat-sys-primary);
      }
      input {
        position: absolute;
        inset: 0;
        opacity: 0;
        cursor: pointer;
      }
    }
  `,
})
export class DocumentChecklist {
  proofNote(item: ChecklistItem): string | null {
    return officialProofNote(item.code, item.current?.status, this.audience());
  }

  readonly checklist = input.required<Checklist>();
  readonly canReview = input(false);
  /** Staff by default; the candidate app reads «En revisión» and the validated count (PLAN D114). */
  readonly audience = input<ChecklistAudience>('staff');
  /** The template's name means something to staff only; the candidate app hides it. */
  readonly showTemplateName = input(true);
  /** The candidate's wording ("Subir foto o PDF"); staff keep the short labels. */
  readonly uploadLabel = input('Subir');
  readonly replaceLabel = input('Reemplazar');
  readonly uploading = input<{ documentTypeId: string; progress: number } | null>(null);
  /** PLAN D151: false hides «Subir» (the candidate with no application in process reads the list only). */
  readonly canUpload = input(true);

  readonly upload = output<{ item: ChecklistItem; file: File }>();
  readonly view = output<ChecklistDocument>();
  /** The row whose current document is decided; the parent reads its type's validity to ask the date (PLAN D115). */
  readonly validate = output<ChecklistItem>();
  readonly reject = output<ChecklistItem>();

  readonly plural = plural;

  statusOf(item: ChecklistItem) {
    return documentStatusLabel(item.current?.status, this.audience());
  }

  counts() {
    return requiredDocuments(this.checklist().items);
  }

  /**
   * What the ring counts: `validated` (Reclutamiento, PLAN D114) or `delivered` (Nómina → Personal, D123: delivered or
   * validated, like the Personal list; review round 1).
   */
  readonly basis = input<'validated' | 'delivered'>('validated');

  /** The API's completeness for {@link basis}; the ring only draws it. */
  percent(): number {
    return checklistPercent(this.checklist(), this.basis());
  }

  percentText(): string {
    return `${Math.trunc(this.percent())} %`;
  }

  formatDate(key: string): string {
    const [y, m, d] = key.split('-');
    return `${d}/${m}/${y}`;
  }

  /** «19/12/2026» in the browser's zone. */
  formatInstant(value: string | Date): string {
    const d = new Date(value);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  pick(item: ChecklistItem, event: Event): void {
    const el = event.target as HTMLInputElement;
    const file = el.files?.[0];
    el.value = '';
    if (file) this.upload.emit({ item, file });
  }
}

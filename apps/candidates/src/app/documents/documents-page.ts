import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { apiMessage } from '@platform/api-client';
import { type ChecklistDocument, type ChecklistItem, DocumentChecklist } from '@platform/ui/document-checklist';
import { confirm } from '@platform/ui/side-panel';
import { type CandidateApplicationDto, type CandidateChecklistDto, type CandidateDocumentsDto, CandidatePortal } from '../data/portal';

/**
 * The toast after an upload. «Te avisaremos» only while an application is open: a closed or hired one gets no email about
 * the review (PLAN D107, D117).
 */
export function uploadedMessage(documentName: string, applications: readonly Pick<CandidateApplicationDto, 'outcome'>[] | undefined): string {
  const open = (applications ?? []).some((a) => a.outcome === 'in_process' || a.outcome === 'selected' || a.outcome === 'paused');
  return open
    ? `${documentName}: entregado. Lo revisaremos y te avisaremos si hace falta algo.`
    : `${documentName}: entregado. Lo revisaremos.`;
}

/**
 * The question before a second file replaces the one already sent; a validated one says it goes back to review (D116).
 * Null when nothing was sent, or the one sent was rejected or expired: sending another is what we asked for.
 */
export function replaceWarning(item: Pick<ChecklistItem, 'nameEs' | 'current'>): { title: string; body: string; confirm: string } | null {
  const d = item.current;
  if (!d || d.status === 'rejected' || d.status === 'expired') return null;
  return {
    title: `¿Reemplazar ${item.nameEs}?`,
    body:
      d.status === 'validated'
        ? 'Ya validamos este documento. Si subes otro archivo, volverá a revisión y tendremos que validarlo de nuevo.'
        : `Ya enviaste un archivo (${d.originalFilename}). ¿Seguro que quieres reemplazarlo?`,
    confirm: 'Reemplazar',
  };
}

/**
 * The line over the checklist (PLAN D151, audit E-12, UX inspection §4): with no application in process the candidate reads the
 * list only — a hire is told the recruiter says whether one is still needed. Null while an application is open.
 */
export function noUploadNote(docs: Pick<CandidateDocumentsDto, 'canUpload' | 'hired'> | undefined): string | null {
  if (!docs || docs.canUpload) return null;
  return docs.hired
    ? 'Ya te contrataron. Tu reclutador te dirá si aún hace falta alguno.'
    : 'No necesitas subir documentos por ahora: no tienes un proceso abierto.';
}

/** «Para HEB – Cajero» / «Para HEB – Cajero y LOGÍSTICA – Ayudante»: whose checklist it is (PLAN D151, audit A-9). */
export function checklistTitle(c: Pick<CandidateChecklistDto, 'openingNames'>): string | null {
  const names = c.openingNames;
  if (!names.length) return null;
  return `Para ${names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`}`;
}

/**
 * «Mis documentos» (SPEC §7): one checklist per open application's template, titled with its vacantes (PLAN D151), with each status — Pendiente,
 * En revisión, Validado, Rechazado (with the reason), Vencido (PLAN D114) — and «Subir foto o PDF»; on a phone the file
 * picker offers the camera. Replacing a file already sent asks first ({@link replaceWarning}).
 */
@Component({
  selector: 'app-documents-page',
  imports: [DocumentChecklist, MatProgressBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page narrow">
      <header class="page-header"><h1>Mis documentos</h1></header>
      <p class="muted intro">Sube una foto clara o un PDF de cada documento (máximo 10 MB). Desde el celular puedes tomar la foto en ese momento.</p>
      @if (note(); as text) {
        <p class="muted intro">{{ text }}</p>
      }
      @if (docs.loading() && !docs.value()) {
        <mat-progress-bar mode="indeterminate" />
      }
      @if (docs.error(); as e) {
        <p class="form-alert" role="alert">{{ e.message }}</p>
      }
      @if (docs.value(); as d) {
        @for (c of d.checklists; track $index) {
          @if (d.checklists.length > 1 || d.canUpload) {
            @if (title(c); as t) {
              <h2 class="section">{{ t }}</h2>
            }
          }
          <ui-document-checklist [checklist]="c.checklist" [uploading]="uploading()" [showTemplateName]="false" audience="candidate"
                                 [canUpload]="d.canUpload" uploadLabel="Subir foto o PDF" replaceLabel="Subir otra vez"
                                 (upload)="upload(d.personId, $event.item, $event.file)" (view)="view($event)" />
        }
      }
    </div>
  `,
  styles: `
    .narrow {
      max-width: 720px;
    }
    .intro {
      margin: 0 0 8px;
    }
    .section {
      margin: 16px 0 4px;
      font: var(--mat-sys-title-small);
    }
  `,
})
export class DocumentsPage {
  private readonly portal = inject(CandidatePortal);
  private readonly snack = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);
  readonly docs = this.portal.documents();
  private readonly applications = this.portal.applications();
  readonly note = computed(() => noUploadNote(this.docs.value()));
  readonly title = checklistTitle;
  readonly uploading = signal<{ documentTypeId: string; progress: number } | null>(null);

  async upload(personId: string, item: ChecklistItem, file: File): Promise<void> {
    const warning = replaceWarning(item);
    if (warning && !(await confirm(this.dialog, warning))) return;
    this.uploading.set({ documentTypeId: item.documentTypeId, progress: 0 });
    try {
      await this.portal.upload(personId, item, file, (progress) => this.uploading.set({ documentTypeId: item.documentTypeId, progress }));
      this.snack.open(uploadedMessage(item.nameEs, this.applications.value()), undefined, { duration: 5000 });
    } catch (e) {
      this.snack.open(apiMessage(e, 'No se pudo subir el archivo. Revisa tu conexión e inténtalo de nuevo.'),
        undefined, { duration: 6000 });
    } finally {
      this.uploading.set(null);
    }
  }

  async view(d: ChecklistDocument): Promise<void> {
    // Open the tab inside the click (popup blockers), then point it at the presigned URL.
    const tab = window.open('', '_blank');
    try {
      const { url } = await this.portal.url(d.id);
      if (tab) tab.location.href = url;
      else window.open(url, '_blank', 'noopener');
    } catch (e) {
      tab?.close();
      this.snack.open(apiMessage(e, 'No se pudo abrir el documento.'), undefined, { duration: 6000 });
    }
  }
}

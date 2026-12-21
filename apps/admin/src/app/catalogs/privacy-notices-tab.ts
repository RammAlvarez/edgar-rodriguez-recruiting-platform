import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { apiFieldMessage } from '@platform/api-client';
import { confirm, hasPlaceholders, MarkdownView, TimestampPipe } from '@platform/ui';
import type { PrivacyAudience, PrivacyNoticeVersionDto } from '../data/api-types';
import { PrivacyNoticesRepository } from '../data/repositories';

/** The body limit of the API (PLAN D128). */
export const MAX_BODY = 50_000;

const WHO: Record<PrivacyAudience, string> = { candidate: 'candidatos', client: 'clientes' };

/** The confirmation before publishing: every user of that audience accepts again at their next visit. */
export function publishConfirmation(audience: PrivacyAudience, next: number): { title: string; body: string; confirm: string } {
  return {
    title: `¿Publicar la versión ${next}?`,
    body: `Todos los ${WHO[audience]} tendrán que aceptarlo de nuevo al entrar.`,
    confirm: 'Publicar',
  };
}

/** The version (`audience:id`) whose text filled the editor, and that text. */
export interface DraftSeed {
  readonly key: string;
  readonly body: string;
}

/**
 * What the editor shows when the current version is read again (review round 1): null keeps it as it is. A refetch of the same
 * version changes nothing; another audience starts from its text; a new version of the same audience replaces the draft when it
 * was not edited, or when the draft is that version's text (review round 2: the version just published from this editor, so
 * the editor follows it and a later version published by someone else replaces it too). Returning the text also makes `next`
 * the seed.
 */
export function reseedDraft(seeded: DraftSeed | null, draft: string, next: DraftSeed): string | null {
  if (!seeded) return next.body;
  if (seeded.key === next.key) return null;
  const audience = (key: string) => key.slice(0, key.indexOf(':'));
  if (audience(seeded.key) === audience(next.key) && draft !== seeded.body && draft !== next.body) return null;
  return next.body;
}

/**
 * The seed after publishing `draft` as version `id` from this editor (review round 2): the draft is that version's text, so it
 * counts as not edited and the next version someone else publishes replaces it.
 */
export function publishedSeed(audience: PrivacyAudience, id: string, draft: string): DraftSeed {
  return { key: `${audience}:${id}`, body: draft };
}

/** The current version of `audience`, or null while the list still belongs to another audience (it is reloading). */
export function currentOf(versions: readonly PrivacyNoticeVersionDto[] | undefined, audience: PrivacyAudience): PrivacyNoticeVersionDto | null {
  const first = versions?.[0];
  return first && first.audience === audience ? first : null;
}

/** «Instalación» for the versions the migrations seeded. */
export function publishedBy(v: Pick<PrivacyNoticeVersionDto, 'publishedByName'>): string {
  return v.publishedByName ?? 'Instalación';
}

/**
 * Catálogos → Avisos de privacidad (PLAN D128): per audience, the current version, an editor with a preview and «Publicar
 * nueva versión» (versions are never edited in place), and the history. A text with «[…]» placeholders is flagged.
 */
@Component({
  selector: 'app-privacy-notices-tab',
  imports: [FormsModule, MatButton, MatButtonToggleGroup, MatButtonToggle, MatFormField, MatLabel, MatHint, MatInput, MatIcon, MatProgressBar, MarkdownView, TimestampPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tab-actions">
      <mat-button-toggle-group [value]="audience()" (change)="select($event.value)" aria-label="Aviso para">
        <mat-button-toggle value="candidate">Candidatos</mat-button-toggle>
        <mat-button-toggle value="client">Clientes</mat-button-toggle>
      </mat-button-toggle-group>
    </div>
    @if (versions.loading() && !versions.value()) {
      <mat-progress-bar mode="indeterminate" />
    }
    @if (versions.error(); as e) {
      <p class="form-alert" role="alert">{{ e.message }}</p>
    }
    @if (current(); as c) {
      <section class="card">
        <div class="current">
          <div>
            <strong>Versión vigente: {{ c.version }}</strong>
            <span class="muted"> · publicada el {{ c.publishedAt | timestamp }} por {{ by(c) }}</span>
          </div>
          @if (placeholders(c.body)) {
            <span class="pill negative">
              <mat-icon fontSet="material-symbols-outlined" inline>warning</mat-icon> Faltan datos por completar
            </span>
          }
        </div>
        <div class="editor-actions">
          <button matButton type="button" (click)="preview.set(!preview())">
            <mat-icon fontSet="material-symbols-outlined">{{ preview() ? 'edit' : 'visibility' }}</mat-icon>{{ preview() ? 'Editar' : 'Vista previa' }}
          </button>
        </div>
        @if (preview()) {
          <div class="preview"><ui-markdown [text]="draft()" /></div>
        } @else {
          <mat-form-field class="editor" subscriptSizing="dynamic">
            <mat-label>Texto del aviso</mat-label>
            <textarea matInput rows="22" [ngModel]="draft()" (ngModelChange)="draft.set($event)"></textarea>
            <mat-hint>
              Títulos con «#» y «##», listas con «- » o «1. », negritas con **texto**. {{ count(draft().length) }} de {{ count(max) }} caracteres.
            </mat-hint>
          </mat-form-field>
        }
        @if (tooLong()) {
          <p class="form-alert" role="alert">El texto admite hasta 50,000 caracteres.</p>
        }
        <div class="publish">
          <button matButton="filled" type="button" [disabled]="!canPublish()" (click)="publish(c)">
            <mat-icon fontSet="material-symbols-outlined">publish</mat-icon>Publicar nueva versión
          </button>
        </div>
      </section>

      <h3 class="section-title">Historial</h3>
      <div class="list-card">
        @for (v of history(); track v.id) {
          <div class="version">
            <span><strong>Versión {{ v.version }}</strong> · {{ v.publishedAt | timestamp }} · {{ by(v) }}</span>
            <button matButton type="button" (click)="viewing.set(viewing() === v.id ? null : v.id)">{{ viewing() === v.id ? 'Ocultar' : 'Ver' }}</button>
          </div>
          @if (viewing() === v.id) {
            <div class="preview"><ui-markdown [text]="v.body" /></div>
          }
        }
      </div>
    }
  `,
  styles: `
    .tab-actions {
      display: flex;
      justify-content: flex-start;
      margin: 16px 0 8px;
    }
    .card {
      padding: 16px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 12px;
      margin-bottom: 16px;
    }
    .current {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .editor-actions,
    .publish {
      display: flex;
      justify-content: flex-end;
      margin: 8px 0;
    }
    .editor {
      width: 100%;
      textarea {
        font-family: var(--mat-sys-body-medium-font, monospace);
      }
    }
    .preview {
      max-height: 60vh;
      overflow-y: auto;
      padding: 12px 16px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 8px;
    }
    .version {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 16px;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
  `,
})
export class PrivacyNoticesTab {
  private readonly repo = inject(PrivacyNoticesRepository);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  readonly max = MAX_BODY;
  readonly audience = signal<PrivacyAudience>('candidate');
  readonly versions = this.repo.versions(() => this.audience());
  /** Only a version of the selected audience: while another audience reloads, the previous list must not fill the editor. */
  readonly current = computed(() => currentOf(this.versions.value(), this.audience()));
  readonly history = computed(() => (this.versions.value() ?? []).filter((v) => v.audience === this.audience()));
  readonly draft = signal('');
  readonly preview = signal(false);
  readonly viewing = signal<string | null>(null);
  readonly busy = signal(false);
  readonly placeholders = hasPlaceholders;
  readonly by = publishedBy;
  readonly count = (n: number) => n.toLocaleString('es-MX');
  readonly tooLong = computed(() => this.draft().length > MAX_BODY);
  readonly canPublish = computed(() => {
    const c = this.current();
    const text = this.draft().trim();
    return !this.busy() && !!c && text.length > 0 && !this.tooLong() && text !== c.body;
  });

  /** The version the editor was last filled from. */
  private seeded: DraftSeed | null = null;

  constructor() {
    // The editor starts from the current text whenever another version becomes current (switching audience, publishing) —
    // not on every refetch of the same one, and not over edits in progress (review round 1).
    effect(() => {
      const c = this.current();
      const audience = this.audience();
      if (!c) return;
      untracked(() => {
        const next = { key: `${audience}:${c.id}`, body: c.body };
        const text = reseedDraft(this.seeded, this.draft(), next);
        if (text === null) return;
        this.draft.set(text);
        this.seeded = next;
      });
    });
  }

  select(audience: PrivacyAudience): void {
    if (audience === this.audience()) return;
    this.audience.set(audience);
    this.viewing.set(null);
    this.preview.set(false);
    this.versions.reload();
  }

  async publish(c: PrivacyNoticeVersionDto): Promise<void> {
    const audience = this.audience();
    if (!(await confirm(this.dialog, publishConfirmation(audience, Number(c.version) + 1)))) return;
    this.busy.set(true);
    try {
      const draft = this.draft();
      const v = await this.repo.publish(audience, draft);
      if (this.audience() === audience && this.draft() === draft) this.seeded = publishedSeed(audience, v.id, draft);
      this.snack.open(`Versión ${v.version} publicada`, undefined, { duration: 5000 });
    } catch (e) {
      this.snack.open(apiFieldMessage(e, 'No se pudo publicar el aviso.'), undefined, { duration: 6000 });
    } finally {
      this.busy.set(false);
    }
  }
}

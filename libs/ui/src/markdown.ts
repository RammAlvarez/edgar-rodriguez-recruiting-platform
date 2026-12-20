import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { type Inline, parseMarkdown } from './markdown-parse';

/**
 * Renders the avisos' Markdown subset (PLAN D128) with Angular templates only: every piece of text is interpolated, so the
 * browser never parses HTML from it (no innerHTML).
 */
@Component({
  selector: 'ui-markdown',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-template #inline let-parts>
      @for (s of asInlines(parts); track $index) {
        @if (s.bold && s.italic) {
          <strong><em>{{ s.text }}</em></strong>
        } @else if (s.bold) {
          <strong>{{ s.text }}</strong>
        } @else if (s.italic) {
          <em>{{ s.text }}</em>
        } @else {
          {{ s.text }}
        }
      }
    </ng-template>
    @for (b of blocks(); track $index) {
      @switch (b.kind) {
        @case ('heading') {
          @if (b.level === 1) {
            <h2 class="md-h1"><ng-container [ngTemplateOutlet]="inline" [ngTemplateOutletContext]="{ $implicit: b.inlines }" /></h2>
          } @else if (b.level === 2) {
            <h3 class="md-h2"><ng-container [ngTemplateOutlet]="inline" [ngTemplateOutletContext]="{ $implicit: b.inlines }" /></h3>
          } @else {
            <h4 class="md-h3"><ng-container [ngTemplateOutlet]="inline" [ngTemplateOutletContext]="{ $implicit: b.inlines }" /></h4>
          }
        }
        @case ('paragraph') {
          <p><ng-container [ngTemplateOutlet]="inline" [ngTemplateOutletContext]="{ $implicit: b.inlines }" /></p>
        }
        @case ('list') {
          @if (b.ordered) {
            <ol>
              @for (item of b.items; track $index) {
                <li><ng-container [ngTemplateOutlet]="inline" [ngTemplateOutletContext]="{ $implicit: item }" /></li>
              }
            </ol>
          } @else {
            <ul>
              @for (item of b.items; track $index) {
                <li><ng-container [ngTemplateOutlet]="inline" [ngTemplateOutletContext]="{ $implicit: item }" /></li>
              }
            </ul>
          }
        }
      }
    }
  `,
  imports: [NgTemplateOutlet],
  styles: `
    :host { display: block; font: var(--mat-sys-body-medium); line-height: 1.55; }
    .md-h1 { font: var(--mat-sys-title-large); margin: 0 0 12px; }
    .md-h2 { font: var(--mat-sys-title-medium); margin: 20px 0 8px; }
    .md-h3 { font: var(--mat-sys-title-small); margin: 16px 0 8px; }
    p { margin: 0 0 10px; }
    ul, ol { margin: 0 0 10px; padding-left: 22px; }
    li { margin-bottom: 6px; }
  `,
})
export class MarkdownView {
  readonly text = input.required<string>();
  readonly blocks = computed(() => parseMarkdown(this.text()));

  asInlines(parts: unknown): readonly Inline[] {
    return parts as readonly Inline[];
  }
}

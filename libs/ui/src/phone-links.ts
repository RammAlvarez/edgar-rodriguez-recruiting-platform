import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { phoneLinks } from '@platform/shared';

/**
 * A phone with «Llamar» (`tel:`) and «WhatsApp» (`wa.me`) links beside it (audit R-21, PLAN D134; D127: links only). Shows «—»
 * without a phone. `<ui-phone [phone]="c.mobilePhone" />`.
 */
@Component({
  selector: 'ui-phone',
  imports: [MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (phone(); as p) {
      <span class="phone">
        <span>{{ p }}</span>
        @if (links(); as l) {
          <a [href]="l.tel" (click)="$event.stopPropagation()" [attr.aria-label]="'Llamar a ' + p" title="Llamar">
            <mat-icon fontSet="material-symbols-outlined">call</mat-icon>
          </a>
          <a [href]="l.whatsapp" target="_blank" rel="noopener" (click)="$event.stopPropagation()"
             [attr.aria-label]="'WhatsApp a ' + p" title="WhatsApp">
            <mat-icon fontSet="material-symbols-outlined">chat</mat-icon>
          </a>
        }
      </span>
    } @else {
      —
    }
  `,
  styles: `
    .phone {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    a {
      display: inline-flex;
      color: var(--mat-sys-primary);
    }
    mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
    }
  `,
})
export class UiPhone {
  readonly phone = input<string | null | undefined>(null);
  readonly links = computed(() => phoneLinks(this.phone()));
}

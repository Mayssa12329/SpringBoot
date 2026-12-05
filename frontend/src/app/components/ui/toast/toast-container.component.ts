import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastService } from './toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="toast-stack" aria-live="polite" aria-atomic="true">
      @for (item of toastService.toasts(); track item.id) {
        <div class="toast-item" [ngClass]="'toast-' + item.type" role="alert">
          <span class="toast-badge">
            @switch (item.type) {
              @case ('success') { ✓ }
              @case ('error') { ✕ }
              @case ('warning') { ⚠ }
              @default { ℹ }
            }
          </span>
          <span class="toast-msg">{{ item.message }}</span>
          <button type="button" class="toast-close" (click)="toastService.remove(item.id)" aria-label="Fermer">×</button>
        </div>
      }
    </div>
  `,
  styles: [`
    .toast-stack {
      position: fixed;
      top: 20px;
      right: 24px;
      z-index: 99999;
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-width: 440px;
      pointer-events: none;
    }

    .toast-item {
      pointer-events: auto;
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 13px 16px;
      border-radius: 14px;
      font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
      font-size: 13.5px;
      font-weight: 600;
      line-height: 1.4;
      color: #ffffff;
      box-shadow: 0 12px 30px rgba(15, 23, 42, 0.22);
      animation: toastSlideIn 0.2s ease-out;
    }

    .toast-success { background: #059669; }
    .toast-error { background: #dc2626; }
    .toast-warning { background: #d97706; }
    .toast-info { background: #0284c7; }

    .toast-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.2);
      font-size: 12px;
      font-weight: 800;
      flex-shrink: 0;
    }

    .toast-msg {
      flex: 1;
    }

    .toast-close {
      background: transparent;
      border: none;
      color: rgba(255, 255, 255, 0.85);
      font-size: 18px;
      line-height: 1;
      cursor: pointer;
      padding: 0 2px;
      flex-shrink: 0;
    }

    .toast-close:hover {
      color: #ffffff;
    }

    @keyframes toastSlideIn {
      from { opacity: 0; transform: translateY(-8px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
  `]
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
}

import { Injectable, signal } from '@angular/core';

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface ToastMessage {
  id: number;
  text: string;
  kind: 'success' | 'warn' | 'error';
  action?: ToastAction;
}

/** Short messages at the bottom right (the old `$.notify`); each one disappears after a few seconds. */
@Injectable({ providedIn: 'root' })
export class Toast {
  readonly messages = signal<readonly ToastMessage[]>([]);
  private nextId = 0;

  /** With an `action` (an Undo), the message stays longer and a click on the action closes it. */
  show(text: string, kind: ToastMessage['kind'] = 'success', action?: ToastAction): void {
    const id = this.nextId++;
    this.messages.update((list) => [...list, { id, text, kind, action }]);
    setTimeout(() => this.close(id), action ? 8000 : 4000);
  }

  run(message: ToastMessage): void {
    this.close(message.id);
    message.action?.run();
  }

  private close(id: number): void {
    this.messages.update((list) => list.filter((m) => m.id !== id));
  }
}

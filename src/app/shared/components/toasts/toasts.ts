import { Component, inject } from '@angular/core';
import { Toast } from '../../services/toast';
import { Button } from '../button/button';

@Component({
  selector: 'app-toasts',
  imports: [Button],
  templateUrl: './toasts.html',
  styleUrl: './toasts.css',
})
export class Toasts {
  protected readonly toast = inject(Toast);
}

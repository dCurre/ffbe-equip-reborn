import { booleanAttribute, Component, input, output } from '@angular/core';
import { STRINGS } from '../../../strings/en';
import { Button } from '../button/button';

/** The "tools" tab of a collection: add everything or remove everything (each one can be undone, if the page offers it). The page asks for confirmation. */
@Component({
  selector: 'app-collection-tools',
  imports: [Button],
  templateUrl: './collection-tools.html',
  styleUrl: './collection-tools.css',
})
export class CollectionTools {
  protected readonly t = STRINGS.collectionTools;
  readonly heading = input.required<string>();
  readonly addLabel = input.required<string>();
  readonly removeLabel = input.required<string>();
  readonly canUndo = input(false, { transform: booleanAttribute });
  readonly canUndoRemove = input(false, { transform: booleanAttribute });
  readonly addAll = output<void>();
  readonly undo = output<void>();
  readonly removeAll = output<void>();
  readonly undoRemove = output<void>();
}

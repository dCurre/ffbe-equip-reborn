import { booleanAttribute, Component, input } from '@angular/core';
import { KillerEntry, KillerList } from '../../../game/components/killer-list/killer-list';
import { STRINGS } from '../../../strings/en';

/** The killers of the Galvanite nodes of an Esper, apart from its other killers (nothing when it has none). */
@Component({
  selector: 'app-esper-limit-break',
  imports: [KillerList],
  templateUrl: './esper-limit-break.html',
  styleUrl: './esper-limit-break.css',
})
export class EsperLimitBreak {
  protected readonly t = STRINGS.esperLimitBreak;
  readonly killers = input<readonly KillerEntry[] | undefined>();
  /** no title line: the killers follow the others, only their values in the Limit Break colour (the table of all Espers) */
  readonly compact = input(false, { transform: booleanAttribute });
}

import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { ailmentList, disablingAilmentList, elementList } from '../../../../core/constants/base-lists';
import { Choice, ChoiceGroup } from '../../../shared/components/choice-group/choice-group';
import { Button } from '../../../shared/components/button/button';
import { RichOption, RichSelect } from '../../../shared/components/rich-select/rich-select';
import { formulaToString } from '../../../../core/formula/formula-text';
import { chooseGoal, int } from '../shared/build-inputs';
import type { CustomGoal } from '../shared/custom-goal';
import { StatePanel } from '../shared/state-panel';
import { NumberField, withinLimits } from '../../../shared/components/number-field/number-field';
import { Icon } from '../../../shared/components/icon/icon';
import { LegacyPicker } from '../legacy-picker/legacy-picker';
import { STRINGS } from '../../../strings/en';
import { Legacy } from '../../../shared/services/legacy';
import { legacyNames, notYetLearned, today, type LegacyEntry } from '../shared/legacy-apply';

const UNSUPPORTED = STRINGS.goal.notSupportedYet;
const TAGS: Record<string, string | undefined> = {
  damage: 'damage',
  stat: 'stat',
  lb: STRINGS.goalPanel.limitBurst,
  skill: 'skill',
  equip: 'equip',
  materia: 'materia',
  esper: 'esper',
  summon: 'summon',
  magic: 'magic',
  multicast: 'multicast',
};
const ucFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** What the build is for: damage, a stat, a skill... and the conditions of the goal. */
@Component({
  selector: 'app-goal-panel',
  imports: [ChoiceGroup, Button, Icon, NumberField, RichSelect, LegacyPicker],
  templateUrl: './goal-panel.html',
  styleUrls: ['../shared/form-common.css', './goal-panel.css'],
})
export class GoalPanel extends StatePanel {
  protected readonly t = STRINGS.goalPanel;
  readonly customGoal = input.required<CustomGoal>();
  /** a search runs: the data of the game must not change under it */
  readonly busy = input(false);
  readonly legacyChange = output<readonly string[]>();
  private readonly legacy = inject(Legacy);
  /** what the switch changes for this unit: the chosen skills, its passives and its equipment with an old value */
  private readonly legacyChanges = computed(() => {
    const unit = this.s.goalUnit();
    if (!unit) return [];
    const choice = this.s.goalChoice();
    const chosen = (choice.startsWith('MULTICAST_') ? this.s.multicastSelection() : [choice]).map((value) =>
      value.replace('SKILL_', ''),
    );
    const enhancements = this.s.unit()?.enhancements ?? [];
    // a passive at +1 / +2 was not reworked
    const enhanced = new Set(enhancements.filter((_, i) => this.s.unit()!.enhancementLevels![i] > 0).map((e) => e.name));
    const skills = [
      ...[...unit.actives, ...unit.magics].filter((skill) => chosen.includes(String(skill.id))),
      ...unit.passives.filter((skill) => !enhanced.has(skill.name)),
    ];
    // the unit on the page no longer has the ones switched off: read from its file as it is today
    const own = this.s.unit();
    const file = own && this.s.unitsWithSkills.get(String(own.id));
    const hidden = file ? notYetLearned(today(file), own, (id) => this.legacy.removed(id, own.id!)) : [];
    return legacyNames(this.legacy, skills, this.s.current()?.build ?? [], hidden);
  });
  /** a row for each one this unit and goal use: the choices of the other units are not its own */
  protected readonly legacyChoices = computed(() => {
    const chosen = this.s.legacy();
    return this.legacyChanges().map((entry) => ({ ...entry, on: chosen.includes(entry.id) }));
  });

  protected setLegacy({ ids, on }: { ids: readonly string[]; on: boolean }): void {
    const others = this.s.legacy().filter((chosen) => !ids.includes(chosen));
    this.legacyChange.emit(on ? [...others, ...ids] : others);
  }

  protected readonly elements = elementList;
  protected readonly withinLimits = withinLimits;
  /** The goals for the select: the picture, and a tag for what each one is (damage, stat, limit burst, skill...). */
  protected readonly goalChoices = computed<RichOption[]>(() =>
    this.s.goalOptions().map((option) => {
      const unsupported = option.label.includes(UNSUPPORTED);
      const label = option.label.replace(UNSUPPORTED, '').replace(STRINGS.goal.limitBurstSuffix, '');
      return {
        value: option.value,
        label,
        disabled: option.disabled,
        icon: option.icon,
        tag: unsupported ? STRINGS.goalPanel.notYet : (option.note ?? TAGS[option.kind]),
        tagKind: unsupported || option.note ? 'unsupported' : option.kind,
        mark: option.upgraded ? '☆' : undefined,
        markTitle: option.upgraded,
      };
    }),
  );

  protected readonly customText = computed(() => {
    const formula = this.s.customFormula();
    return formula ? formulaToString(formula) : '';
  });
  protected readonly forcedElementChoices: Choice[] = [...elementList, 'noElement'].map((value) => ({
    value,
    tooltip:
      value === 'noElement' ? STRINGS.goalPanel.preventElementalWeapons : STRINGS.goalPanel.forceUseOf(ucFirst(value)),
  }));
  protected readonly ailmentChoices: Choice[] = ailmentList
    .slice(0, 9)
    .map((value) => ({ value, tooltip: ucFirst(value) }));
  protected readonly variousChoices: Choice[] = [
    { value: 'evade.physical', label: STRINGS.goalPanel.n100PhysicalEvasion },
    { value: 'accuracy', label: STRINGS.goalPanel.n100Accuracy },
    { value: 'drawAttacks', label: STRINGS.goalPanel.n100DrawAttacks },
  ];

  /** Cycles the ailment immunities: all of them, only the disabling ones, none (death stays as it is). */
  protected switchAilments(): void {
    const selected = this.s.ailmentImmunities();
    const others = selected.filter((ailment) => ailment !== 'death');
    let next: readonly string[];
    if (others.length === 8) next = disablingAilmentList;
    else if (others.length === 4 && disablingAilmentList.every((ailment) => others.includes(ailment))) next = [];
    else next = ailmentList.slice(0, 8);
    this.s.ailmentImmunities.set(selected.includes('death') ? [...next, 'death'] : next);
    this.s.refresh();
  }

  /** The additional conditions are folded away until the goal has some (a link, a saved team). */
  protected readonly optionsOpen = signal(false);
  private readonly hasConditions = computed(
    () =>
      !!this.s.chainMultiplier() ||
      this.s.forcedElements().length > 0 ||
      this.s.ailmentImmunities().length > 0 ||
      this.s.various().length > 0 ||
      Object.values(this.s.goalResists()).some((value) => int(value) > 0),
  );

  constructor() {
    super();
    effect(() => {
      if (this.hasConditions()) this.optionsOpen.set(true);
    });
  }

  protected setChainMax(): void {
    this.s.chainMultiplier.set('MAX');
    this.s.refresh();
  }

  protected chooseGoal(value: string): void {
    chooseGoal(this.s, value);
  }

  protected chooseMulticast(index: number, value: string): void {
    this.s.multicastSelection.update((selection) => selection.map((s, i) => (i === index ? value : s)));
    this.s.refresh();
  }

  protected setGoalResist(element: string, value: string): void {
    this.s.goalResists.update((r) => ({ ...r, [element]: value }));
    this.s.refresh();
  }
}

import { Component, computed, inject, input, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { baseStats, elementList } from '../../../../core/constants/base-lists';
import { MAX_POTS, topLevel } from '../shared/unit-loader';
import { saveUnitFilter, UnitListFilters } from '../shared/unit-list-filters';
import { updateGoal } from '../shared/build-inputs';
import { Choice, ChoiceGroup } from '../../../shared/components/choice-group/choice-group';
import { Button } from '../../../shared/components/button/button';
import { RichSelect } from '../../../shared/components/rich-select/rich-select';
import { Panel } from '../../../shared/components/panel/panel';
import { rarityPictureId } from '../../../shared/helpers/unit-picture';
import { wikiUrl } from '../../../shared/helpers/wiki';
import type { UnitLoader } from '../shared/unit-loader';
import { StatePanel } from '../shared/state-panel';
import { UnitBuffs } from '../unit-buffs/unit-buffs';
import { UnitEquipable } from '../unit-equipable/unit-equipable';
import { UnitStats } from '../unit-stats/unit-stats';
import { Icon } from '../../../shared/components/icon/icon';
import { RarityStars } from '../../../shared/components/rarity-stars/rarity-stars';
import { ServerContext } from '../../../shared/services/server-context';
import { STRINGS } from '../../../strings/en';
import { UNIT_POTS } from '../../../../core/constants/stat-values';

const ucFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** The unit of the page: its level, enhancements, stats with pots and buffs, and the equipment it can use. */
@Component({
  selector: 'app-unit-panel',
  imports: [Button, RichSelect, Panel, ChoiceGroup, UnitStats, UnitBuffs, UnitEquipable, Icon, RarityStars, RouterLink],
  templateUrl: './unit-panel.html',
  styleUrls: ['../shared/form-common.css', './unit-panel.css'],
})
export class UnitPanel extends StatePanel {
  protected readonly rarityPictureId = rarityPictureId;
  protected readonly t = STRINGS.unitPanel;
  protected readonly serverContext = inject(ServerContext);
  readonly loader = input.required<UnitLoader>();
  /** `choose`: the line to choose the unit (inside the card of the goal); `details`: its panel with the stats */
  readonly part = input<'choose' | 'details'>('details');
  private readonly unitList = viewChild(RichSelect);

  /** Opens the list to choose the unit. */
  focusUnit(): void {
    this.unitList()?.show();
  }

  /** Up to 6★ from the top of the rarity down to 1; 7★ and NV above 100 (to 120, 130 for NV+), as the core scales them. */
  protected levels(): string[] {
    const unit = this.s.unit();
    if (!unit) return [];
    const top = topLevel(unit);
    const lowest = top > 100 ? 101 : 1;
    return Array.from({ length: top - lowest + 1 }, (_, i) => String(top - i));
  }

  protected wikiUrl(): string {
    const unit = this.s.unit();
    // what Elvlin made for Exvius Offline has no page
    return unit && unit.server !== 'Offline' ? wikiUrl(unit.wikiEntry ?? unit.name) : '';
  }

  /** From the highest EX level of the unit down to EX+0, as the unit levels. */
  protected readonly exLevels = computed(() =>
    Array.from({ length: (this.s.unit()?.exAwakening?.length ?? 3) + 1 }, (_, i) => String(i)).reverse(),
  );

  /** A checkbox of the unit list: the page changes and the browser keeps the choice (the page itself turning one off for a unit it hides is not a choice). */
  protected async setFilter(name: keyof UnitListFilters, value: boolean): Promise<void> {
    this.s[name].set(value);
    saveUnitFilter(name, value);
    // "Only NV" and "Only NV+" are one choice or the other, never both
    const other = name === 'onlyNvUnits' ? 'onlyNvPlusUnits' : name === 'onlyNvPlusUnits' ? 'onlyNvUnits' : null;
    if (value && other) this.setFilter(other, false);
    // the unit already on the page takes the user's stats too
    if (value && name === 'onlyOwnedUnits' && this.s.unit()) {
      await this.loader().applyOwned();
      this.afterUnitChange();
    }
  }

  protected readonly elementChoices: Choice[] = elementList.map((value) => ({ value, tooltip: ucFirst(value) }));

  protected readonly unitName = computed(() => this.s.unitOptions().find((o) => o.id === this.s.unitId())?.label ?? '');

  protected readonly unitChoices = computed(() =>
    this.s.unitOptions().map((o) => ({ value: o.label, label: o.label, alias: o.alias })),
  );

  protected chooseUnitByName(name: string): void {
    const option = this.s.unitOptions().find((o) => o.label === name);
    if (option) this.loader().choose(option.id);
  }

  protected enhancementOptions(index: number): { value: number; label: string }[] {
    const enhancement = this.s.unit()?.enhancements?.[index];
    if (!enhancement) return [];
    const levels = enhancement.levels;
    // the highest level first, as the unit levels
    return levels
      .map((_, j) => {
        let label: string;
        if (levels.length === 2 && levels[0].length === 0)
          label =
            j === 0 ? STRINGS.unitPanel.notUnlocked(enhancement.name) : STRINGS.unitPanel.unlocked(enhancement.name);
        else if (levels.length === 4 && levels[0].length === 0)
          label =
            j === 0
              ? STRINGS.unitPanel.notUnlocked(enhancement.name)
              : j === 1
                ? enhancement.name
                : `${enhancement.name} +${j - 1}`;
        else label = `${enhancement.name} +${j}`;
        return { value: j, label };
      })
      .reverse();
  }

  protected async changeEnhancement(index: number, event: Event): Promise<void> {
    if (!this.s.unit()?.enhancementLevels) return;
    await this.loader().setEnhancement(index, parseInt((event.target as HTMLSelectElement).value, 10));
  }

  /** The pots button: none, all, or the pots of the game. */
  protected switchPots(): void {
    const unit = this.s.unit();
    if (!unit) return;
    const values = baseStats.map((stat) => parseInt(this.s.pots()[stat], 10) || 0);
    const max = baseStats.map((stat) => Math.floor(UNIT_POTS[stat] * MAX_POTS));
    let next: number[];
    if (values.every((v) => v === 0)) next = max;
    else if (values.some((v, i) => v < max[i])) next = baseStats.map(() => 0);
    else next = baseStats.map((stat) => UNIT_POTS[stat]);
    this.s.pots.set(Object.fromEntries(baseStats.map((stat, i) => [stat, String(next[i])])));
    this.s.refresh();
  }

  protected setLevel(value: string): void {
    this.s.level.set(value);
    const build = this.s.build();
    build.level = parseInt(value, 10);
    this.afterUnitChange();
  }

  /** From 10 over levels down to 0, at any level (the game has an NV+ at level 127 with 3). */
  protected readonly overLevels = Array.from({ length: 11 }, (_, i) => String(10 - i));

  protected setOverLevel(value: string): void {
    this.s.overLevel.set(value);
    this.s.build().overLevel = parseInt(value, 10);
    this.afterUnitChange();
  }

  protected setExLevel(value: string): void {
    this.s.exLevel.set(value);
    this.s.build().setExAwakeningLevel(parseInt(value, 10));
    this.afterUnitChange();
  }

  protected readonly lbLevelOptions = computed(() =>
    Array.from({ length: this.s.lbLevels() }, (_, i) => String(this.s.lbLevels() - i)),
  );
  /** The level shown: the maximum one when none was chosen, or the chosen one is over the levels of this LB. */
  protected readonly lbLevel = computed(() => {
    const chosen = this.s.lbLevel();
    return chosen && Number(chosen) < this.s.lbLevels() ? chosen : String(this.s.lbLevels());
  });

  protected setLbLevel(value: string): void {
    this.s.lbLevel.set(Number(value) < this.s.lbLevels() ? value : '');
    this.afterUnitChange();
  }

  private afterUnitChange(): void {
    this.s.recalculateApplicableSkills();
    this.s.refresh();
    // a level can change the LB of the unit (a passive learned at it replaces the LB): the goal follows
    const goal = this.s.goalChoice();
    updateGoal(this.s);
    if (this.s.goalChoice() !== goal) this.s.refresh();
  }
}

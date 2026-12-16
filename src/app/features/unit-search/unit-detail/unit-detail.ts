import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  model,
  output,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { ailmentList, elementList, killerList } from '../../../../core/constants/base-lists';
import { RouterLink } from '@angular/router';
import { roleList } from '../../../../core/constants/unit-restrictions';
import { KillerList } from '../../../game/components/killer-list/killer-list';
import { ValueGroup } from '../../../game/components/value-group/value-group';
import { Button } from '../../../shared/components/button/button';
import { Icon } from '../../../shared/components/icon/icon';
import { RarityStars } from '../../../shared/components/rarity-stars/rarity-stars';
import { TabBar } from '../../../shared/components/tab-bar/tab-bar';
import { WikiLink } from '../../../shared/components/wiki-link/wiki-link';
import { highlightText } from '../../../shared/helpers/highlight';
import { rarityPictureId } from '../../../shared/helpers/unit-picture';
import { ServerContext } from '../../../shared/services/server-context';
import { StaticData } from '../../../shared/services/static-data';
import { STRINGS } from '../../../strings/en';
import { BuilderForms, formSearchData, withFormData } from '../form-search-data';
import { baseName, latestUpgrades } from '../latest-upgrades';
import { askedValues, effectAmounts, matchedValues, valueId, whereFound } from '../matched-values';
import { UnitContext } from '../unit-context';
import { UnitLimitBurst } from '../unit-limit-burst/unit-limit-burst';
import { showPlaceholder } from '../unit-picture-fallback';
import {
  matchesEffect,
  Result,
  skillsToDisplay,
  SkillUnit,
  unitAtForm,
  unitForms,
  UnitSearchState,
} from '../unit-search-model';
import { UnitSkill } from '../unit-skill/unit-skill';
import type { OwnSkill, SkillEntry } from '../../../../core/skill-data';
import { ItemsById } from '../unit-skill-model';

export type DetailTab = 'skills' | 'traits';

interface Killers {
  name: string;
  physical?: number;
  magical?: number;
}

interface Resist {
  name: string;
  value: number;
  selected: boolean;
}

/** The icon, or the whole figure (`ills`), of a unit at its max rarity. */
export function unitPicture(unit: SkillUnit, kind: 'icon' | 'ills'): string {
  const max = unit.max_rarity === 'NV' ? '7' : unit.max_rarity;
  return `img/units/unit_${kind}_${rarityPictureId(unit.id, max)}.png`;
}

/** The roles of a unit, the ones that are not searched dimmed while some role is searched. */
export function unitRoles(unit: SkillUnit, searched: readonly string[]): { name: string; dimmed: boolean }[] {
  return roleList
    .filter((name) => unit.roles?.includes(name))
    .map((name) => ({ name, dimmed: searched.length > 0 && !searched.includes(name) }));
}

/** The unit picked in Unit Search: the amounts that matched, its figure, its skills, its killers and resistances. */
@Component({
  selector: 'app-unit-detail',
  imports: [Button, WikiLink, KillerList, ValueGroup, UnitLimitBurst, UnitSkill, Icon, RarityStars, TabBar, RouterLink],
  providers: [UnitContext],
  templateUrl: './unit-detail.html',
  styleUrls: ['../../../shared/styles/result-detail.css', './unit-detail.css'],
})
export class UnitDetail {
  protected readonly t = STRINGS.unitResult;
  protected readonly words = STRINGS.unitSearch;
  protected readonly limitBurst = STRINGS.unitResult.limitBurst;
  protected readonly showPlaceholder = showPlaceholder;
  private readonly context = inject(UnitContext);
  private readonly serverContext = inject(ServerContext);
  private readonly staticData = inject(StaticData);
  readonly result = input.required<Result>();
  readonly state = input.required<UnitSearchState>();
  readonly itemsById = input.required<ItemsById>();
  readonly toggleSkills = output<void>();
  readonly tab = model<DetailTab>('skills');
  private readonly skills = viewChild<ElementRef<HTMLElement>>('skillsBox');
  /** the names of the groups of skills, by their class */
  protected readonly labels: Record<string, string> = {
    actives: STRINGS.unitResult.actives,
    passives: STRINGS.unitResult.passives,
    magics: STRINGS.unitResult.magics,
  };

  protected readonly forms = computed(() => unitForms(this.result().unit));
  /** the rarity the user picked for this unit, also from a link ('': none) */
  readonly pickedForm = input('');
  readonly formPicked = output<string>();
  /** the rarity the unit is shown at: the one picked, if the unit has it, else its max one */
  protected readonly form = computed(
    () => this.forms().find((form) => form === this.pickedForm()) ?? this.result().unit.max_rarity,
  );
  /** the Builder data of a lower rarity (`withFormData`): loaded once one is picked */
  private readonly builderForms = resource({
    params: () => (this.form() === this.result().unit.max_rarity ? undefined : true),
    loader: () => this.staticData.get<BuilderForms>('unitsWithPassives', true),
  });
  protected readonly unit = computed(() => {
    const unit = unitAtForm(this.result().unit, this.form());
    return unit !== this.result().unit && this.builderForms.hasValue() ? withFormData(unit, this.builderForms.value()) : unit;
  });
  protected readonly nvPlus = computed(() => !!this.result().searchData.nvPlus && !this.result().searchData.plainNv);
  // in the link itself, as the monsters of Events: it works in a new tab too
  protected readonly builderParams = computed(() => {
    const { maxRarity, plainNv } = this.result().searchData;
    // the Builder's list: `<unit>-<rarity>` for a lower one, `<unit>-NV` for an NV+ unit as plain NV
    const suffix = this.form() !== maxRarity ? `-${this.form()}` : plainNv ? '-NV' : '';
    return { ...this.serverContext.linkParams(), unit: this.unit().id + suffix };
  });
  protected readonly roles = computed(() => unitRoles(this.unit(), this.state().roles));
  protected readonly figure = computed(() => unitPicture(this.unit(), 'ills'));
  protected readonly rarity = computed(() => (this.nvPlus() && this.form() === 'NV' ? 'NV+' : this.form()));
  /** the amounts, killers and resistances of the rarity shown */
  private readonly searchData = computed(() => {
    const { unit, searchData } = this.result();
    return this.form() === unit.max_rarity ? searchData : formSearchData(this.unit(), searchData);
  });
  protected readonly values = computed(() => {
    const asked = askedValues(this.state());
    return matchedValues(this.searchData(), this.state()).map((match) => ({
      ...match,
      ...asked.find((value) => value.id === valueId(match))!,
      where: whereFound(match),
    }));
  });

  // --- The skills ---
  private readonly matched = computed(() => skillsToDisplay(this.unit(), { ...this.state(), fullyDisplayedUnits: [] }));
  /** the search asks nothing of the skills: all of them are shown, with no toggle */
  protected readonly unmatched = computed(() => !this.matched().length);
  protected readonly open = computed(
    () => this.unmatched() || this.state().fullyDisplayedUnits.includes(this.unit().id),
  );
  private readonly ids = computed(() =>
    this.open()
      ? skillsToDisplay(this.unit(), { ...this.state(), fullyDisplayedUnits: [this.unit().id] })
      : this.matched(),
  );
  protected readonly showLb = computed(() => this.ids().includes('lb'));
  protected readonly tabs = computed((): { key: DetailTab; title: string }[] => [
    { key: 'skills', title: this.open() ? this.t.skills : this.t.matchingSkills },
    { key: 'traits', title: this.t.killersAndResistances },
  ]);
  /**
   * A skill is shown at one level of its upgrades, with all its levels even when only some match the search (the others
   * are disabled); closed, with only the effects that match the search.
   */
  protected readonly compact = computed(() => {
    const unit = this.unit();
    const ids = this.ids();
    const group = (cls: 'actives' | 'passives' | 'magics') => {
      const names = new Set(unit[cls].map(baseName));
      const locked = new Set((unit.locked?.[cls] ?? []).filter((skill) => names.has(baseName(skill))));
      return {
        cls,
        skills: latestUpgrades([...unit[cls], ...locked])
        .filter(({ levels }) => levels.some((level) => ids.includes(level.id)))
        .map(({ skill, levels }) => ({
          skill,
          levels: levels.map((level) => ({
            skill: level,
            only: this.only(level, cls === 'passives' ? cls : 'actives'),
            locked: locked.has(level),
          })),
        })),
      };
    };
    return [group('actives'), group('passives'), group('magics')].filter((g) => g.skills.length);
  });
  protected readonly onlyLb = computed(() => this.only({}, 'lb'));
  /** a skill opened or closed, or another level picked: its texts are marked again */
  protected readonly redraw = signal(0);
  /** the amounts to mark in the texts of the skills (of every level of their upgrades) */
  private readonly marked = computed(() => {
    if (this.open()) return [];
    const lines = this.compact().flatMap((group) =>
      group.skills.flatMap(({ levels }) =>
        levels.flatMap(({ skill, only, locked }) => (locked ? [] : skill.effects.filter(only!))),
      ),
    );
    if (this.showLb()) lines.push(...this.unit().lb.maxEffects.filter(this.onlyLb()!));
    return effectAmounts(lines, this.state()).map((amount) => `${amount}%`);
  });

  // --- The killers and resistances ---
  protected readonly killers = computed(() => passiveKillers(this.searchData()));
  protected readonly killerSelection = computed(() => {
    const { criteria } = this.state();
    return { physical: criteria.physicalKillers.values, magical: criteria.magicalKillers.values };
  });
  protected readonly elementResists = computed(() =>
    resistances(this.searchData().passives.elementalResist, elementList, this.state().criteria.elements.values),
  );
  protected readonly ailmentResists = computed(() =>
    resistances(this.searchData().passives.ailmentResist, ailmentList, this.state().criteria.ailments.values),
  );
  protected readonly elementGroups = computed(() => byValue(this.elementResists()));
  protected readonly ailmentGroups = computed(() => byValue(this.ailmentResists()));
  protected readonly hasTraits = computed(
    () => !!(this.killers().length || this.elementResists().length || this.ailmentResists().length),
  );

  constructor() {
    this.context.unit = this.unit;
    this.context.itemsById = this.itemsById;
    afterRenderEffect(() => {
      this.redraw();
      const marked = this.marked();
      const box = this.skills()?.nativeElement;
      if (box) highlightText(box, marked, 'matched');
    });
  }

  private only(
    skill: { chainFamily?: string; chainTag?: boolean },
    type: string,
  ): ((entry: SkillEntry) => boolean) | undefined {
    const state = this.state();
    return this.open() ? undefined : (entry) => matchesEffect(state, skill, entry, type);
  }
}

/** The passive killers of the unit, by race. */
function passiveKillers(search: Result['searchData']): Killers[] {
  const killers: Killers[] = [];
  const add = (name: string, kind: 'physical' | 'magical', value: number): void => {
    const killer = killers.find((k) => k.name === name) ?? killers[killers.push({ name }) - 1];
    killer[kind] = (killer[kind] ?? 0) + value;
  };
  for (let i = killerList.length; i--;) {
    const race = killerList[i];
    const physical = search.passives.physicalKillers?.[race];
    const magical = search.passives.magicalKillers?.[race];
    if (physical) add(race, 'physical', physical);
    if (magical) add(race, 'magical', magical);
  }
  return killers;
}

/** The resistances of the unit, in the order of the list, the searched ones marked. */
function resistances(
  values: Record<string, number> | undefined,
  list: string[],
  selected: readonly string[],
): Resist[] {
  if (!values) return [];
  return list
    .filter((name) => values[name])
    .map((name) => ({ name, value: values[name], selected: selected.includes(name) }));
}

/** The resistances that share a value go together, the biggest values first (as the killers). */
function byValue(resists: readonly Resist[]): { value: number; names: string[]; selected: boolean }[] {
  const groups = new Map<number, { value: number; names: string[]; selected: boolean }>();
  for (const { name, value, selected } of resists) {
    const group = groups.get(value) ?? { value, names: [], selected: false };
    group.names.push(name);
    group.selected ||= selected;
    groups.set(value, group);
  }
  return [...groups.values()].sort((a, b) => b.value - a.value);
}

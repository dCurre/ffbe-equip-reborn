import { Component, computed, input, output } from '@angular/core';
import { Button } from '../../../shared/components/button/button';
import { Icon } from '../../../shared/components/icon/icon';
import { OfflineBadge } from '../../../shared/components/offline-badge/offline-badge';
import { RarityStars } from '../../../shared/components/rarity-stars/rarity-stars';
import { STRINGS } from '../../../strings/en';
import type { Result, UnitSearchState } from '../unit-search-model';
import { showPlaceholder } from '../unit-picture-fallback';
import { unitPicture, unitRoles } from '../unit-detail/unit-detail';
import { AskedValue, matchedValues, valueId, whereFound } from '../matched-values';

/** The units found, one per row: picture, name and the amount of each value asked. A column sorts them. */
@Component({
  selector: 'app-unit-list',
  imports: [Button, Icon, OfflineBadge, RarityStars],
  templateUrl: './unit-list.html',
  styleUrls: ['../../../shared/styles/result-list.css', './unit-list.css'],
})
export class UnitList {
  protected readonly t = STRINGS.unitResult;
  protected readonly showPlaceholder = showPlaceholder;
  readonly results = input.required<readonly Result[]>();
  readonly state = input.required<UnitSearchState>();
  readonly columns = input.required<readonly AskedValue[]>();
  /** the id of the column the units are sorted by */
  readonly sortedBy = input<string>();
  /** the id of the unit whose detail is shown */
  readonly selected = input<string>();
  readonly picked = output<string>();
  readonly sort = output<string>();

  protected readonly rows = computed(() =>
    this.results().map(({ unit, searchData }) => {
      const matched = matchedValues(searchData, this.state());
      return {
        id: unit.id,
        name: unit.name,
        image: unitPicture(unit, 'icon'),
        /** the base rarity, when the unit can be awakened beyond it */
        minRarity: unit.min_rarity !== unit.max_rarity ? unit.min_rarity : undefined,
        rarity: searchData.nvPlus && !searchData.plainNv && unit.max_rarity === 'NV' ? 'NV+' : unit.max_rarity,
        roles: unitRoles(unit, this.state().roles),
        offline: unit.server === 'Offline',
        cells: this.columns().map((column) => {
          const match = matched.find((m) => valueId(m) === column.id);
          return { id: column.id, amount: match?.amount, where: match ? whereFound(match) : '' };
        }),
      };
    }),
  );
}

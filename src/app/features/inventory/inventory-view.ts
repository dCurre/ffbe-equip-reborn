import { texts } from '../../shared/helpers/unknown-values';

/** What the Inventory page shows (the tab and its filters), remembered in the browser. */
export const SAVED_TABS = ['equipment', 'materia', 'consumables', 'farmableStmr', 'history'] as const;
export const SORTS = ['hp', 'mp', 'atk', 'def', 'mag', 'spr', 'name'];

export type SortChoice = { stat: string; ascending: boolean };

export interface InventoryView {
  /** the tools tab is not remembered: the page does not open on "Remove all" */
  tab: (typeof SAVED_TABS)[number];
  onlyOwned: boolean;
  onlyEnhanced: boolean;
  onlyExAbilities: boolean;
  onlyTimeLimited: boolean;
  /** the consumables with a Japanese name (Japan only) are hidden; on unless turned off */
  excludeJp: boolean;
  stmrMoogle: number;
  types: string[];
  excludedTypes: string[];
  restrictions: string[];
  /** the sort chosen on each tab */
  sorts: Record<string, SortChoice>;
}

const VIEW_KEY = 'inventoryView';

/** What the user chose last; whatever is missing or cannot be read is as on a first visit. */
export function savedView(): InventoryView {
  let saved: Partial<Record<keyof InventoryView, unknown>> = {};
  try {
    saved = JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null') ?? {};
  } catch {
    // blocked storage, or a value that cannot be read
  }
  const sorts = Object.entries((saved.sorts ?? {}) as Record<string, Partial<SortChoice> | null>);
  return {
    tab: SAVED_TABS.find((tab) => tab === saved.tab) ?? 'equipment',
    onlyOwned: saved.onlyOwned === true,
    onlyEnhanced: saved.onlyEnhanced === true,
    onlyExAbilities: saved.onlyExAbilities === true,
    onlyTimeLimited: saved.onlyTimeLimited === true,
    excludeJp: saved.excludeJp !== false,
    stmrMoogle: Number.isFinite(saved.stmrMoogle) ? (saved.stmrMoogle as number) : 0,
    types: texts(saved.types),
    excludedTypes: texts(saved.excludedTypes),
    restrictions: texts(saved.restrictions),
    sorts: Object.fromEntries(
      sorts.flatMap(([tab, sort]) =>
        sort && SORTS.includes(sort.stat as string)
          ? [[tab, { stat: sort.stat as string, ascending: sort.ascending === true }]]
          : [],
      ),
    ),
  };
}

export function saveView(view: Omit<InventoryView, 'tab' | 'sorts'> & { tab: string; sorts: object }): void {
  try {
    // on the tools tab the tab saved before stays
    const tab = SAVED_TABS.find((t) => t === view.tab) ?? savedView().tab;
    localStorage.setItem(VIEW_KEY, JSON.stringify({ ...view, tab }));
  } catch {
    // private window or blocked storage: the choice just lasts for this visit
  }
}

/** The checkboxes of the unit list of the Builder: what the user chose last stays for the next visit (this browser only). */
export interface UnitListFilters {
  onlyNvUnits: boolean;
  onlyNvPlusUnits: boolean;
  onlyOwnedUnits: boolean;
}

const KEY = 'builderUnitFilters';
const DEFAULTS: UnitListFilters = { onlyNvUnits: true, onlyNvPlusUnits: false, onlyOwnedUnits: false };

/** The saved choices; the ones never saved, or that cannot be read, have their default. */
export function savedUnitFilters(): UnitListFilters {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Record<string, unknown>> | null;
    return Object.fromEntries(
      Object.entries(DEFAULTS).map(([name, value]) => [name, typeof saved?.[name] === 'boolean' ? saved[name] : value]),
    ) as unknown as UnitListFilters;
  } catch {
    // blocked storage, or a value that cannot be read: the defaults
    return { ...DEFAULTS };
  }
}

export function saveUnitFilter(name: keyof UnitListFilters, value: boolean): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...savedUnitFilters(), [name]: value }));
  } catch {
    // private window or blocked storage: the choice just lasts for this visit
  }
}

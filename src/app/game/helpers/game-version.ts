import type { Choice } from '../../shared/components/choice-group/choice-group';
import { STRINGS } from '../../strings/en';

/** The versions of the game a unit or an item comes from: its `server`, none for Global. */
export const GAME_VERSIONS = ['GL', 'JP', 'Offline'] as const;

export const versionOf = (entry: { readonly server?: unknown }): string => (entry.server as string | undefined) ?? 'GL';

/** The buttons of the version filter (Encyclopedia, Unit Search). */
export const versionChoices: Choice[] = GAME_VERSIONS.map((version) => ({
  value: version,
  label: STRINGS.gameVersions[version],
  tooltip: STRINGS.gameVersions.tooltips[version],
}));

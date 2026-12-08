import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { is7StarOrNV, isNVA } from '../../../../core/constants/unit-restrictions';
import { Inventory, OwnedUnit } from '../../../shared/services/inventory';
import { Alert } from '../../../shared/components/alert/alert';
import { Modal } from '../../../shared/components/modal/modal';
import { ExLevel } from '../../../shared/components/ex-level/ex-level';
import { RarityStars } from '../../../shared/components/rarity-stars/rarity-stars';
import {
  applyEdit,
  copiesByRarity,
  copyKey,
  GameUnit,
  maxTrust,
  num,
  parseMoogles,
  RarityCopies,
  removeLostTrust,
  UnitEdit,
  unlockedTrust,
} from '../unit-model';
import { STRINGS } from '../../../strings/en';

/** Edits what the user owns of one unit: the copies, the TMR / STMR owned, the NV extras and the TMR moogles. */
@Component({
  selector: 'app-unit-edit-modal',
  imports: [Alert, ExLevel, FormsModule, Modal, RarityStars],
  templateUrl: './unit-edit-modal.html',
  styleUrl: './unit-edit-modal.css',
})
export class UnitEditModal {
  protected readonly t = STRINGS.unitEditModal;
  private readonly inventory = inject(Inventory);
  /** the units with a TMR in the game: only those have moogles to edit */
  readonly tmr = input.required<Record<string, { id: string }>>();
  /** the STMR of each unit */
  readonly stmr = input.required<Record<string, { id: string }>>();
  /** the unit changed */
  readonly saved = output<GameUnit>();

  protected readonly unit = signal<GameUnit | null>(null);
  protected readonly open = signal(false);
  protected readonly error = signal('');
  protected edit: UnitEdit = emptyEdit();
  /** the rarities of the unit and the copies owned at each one (the fields of the dialog) */
  protected rarities: (RarityCopies & { key: string })[] = [];
  protected copies: Record<string, number> = {};
  /** the TMR / STMR of the unit in the inventory */
  protected owned = { tmr: 0, stmr: 0 };
  /** what `owned` held when the dialog opened: only a change of it unlocks (or locks) the TMR / STMR of the unit */
  private opened = { tmr: 0, stmr: 0 };

  /** Opens the dialog on a unit, with what the user owns of it. */
  show(unit: GameUnit): void {
    this.owned = {
      tmr: this.inventory.count(this.tmr()[unit.id]?.id ?? ''),
      stmr: this.inventory.count(this.stmr()[unit.id]?.id ?? ''),
    };
    this.opened = { ...this.owned };
    const mine: Partial<OwnedUnit> = this.inventory.units()[unit.id] ?? {};
    const byRarity = copiesByRarity(unit, this.inventory.units()[unit.id]);
    this.rarities = byRarity.map((copy) => ({ ...copy, key: copyKey(copy) }));
    this.copies = Object.fromEntries(this.rarities.map((copy) => [copy.key, copy.count]));
    this.edit = {
      number: mine.number ?? 0,
      base: {},
      sevenStar: mine.sevenStar ?? 0,
      nv: mine.nv ?? 0,
      ex: [0, 0, 0, 0],
      nvPlusEx: [0, 0, 0, 0],
      fragments: unit.fragmentId ? (this.inventory.consumables()[unit.fragmentId] ?? 0) : 0,
      tmrMoogles: (mine.tmrMoogles ?? []).join(', '),
    };
    this.error.set('');
    this.unit.set(unit);
    this.open.set(true);
  }

  protected save(): void {
    const unit = this.unit()!;
    const moogles = parseMoogles(this.edit.tmrMoogles);
    if (!moogles) {
      this.error.set(STRINGS.unitEditModal.wrongTmrMoogles);
      return;
    }
    const values: UnitEdit = {
      ...this.edit,
      ...this.copiesEdit(),
      fragments: num(this.edit.fragments),
    };
    const max = maxTrust(unit, values);
    const trust = { tmr: this.tmr()[unit.id], stmr: this.stmr()[unit.id] };
    const items = this.inventory.items();
    // only a quantity the user changed is written (no more than the copies allow, or than there already was)
    const change = { tmr: 0, stmr: 0 };
    for (const kind of ['tmr', 'stmr'] as const) {
      const item = trust[kind];
      const typed = Math.max(0, num(this.owned[kind]));
      if (!item || typed === this.opened[kind]) continue;
      const count = Math.min(typed, Math.max(max[kind], this.opened[kind]));
      change[kind] = count - this.opened[kind];
      if (count) items[item.id] = count;
      else delete items[item.id];
    }
    const before = unlockedTrust(this.inventory.units()[unit.id]);
    applyEdit(this.inventory.units(), unit, values, moogles, change);
    removeLostTrust(items, before, this.inventory.units()[unit.id], trust, change);
    if (unit.max_rarity === 'NV' && unit.fragmentId) this.inventory.consumables()[unit.fragmentId] = values.fragments;
    this.open.set(false);
    this.saved.emit(unit);
  }

  /** The most TMR / STMR the unit can have with the copies typed so far. */
  protected max(): { tmr: number; stmr: number } {
    return maxTrust(this.unit()!, this.copiesEdit());
  }

  /** The copies typed at each rarity as the counts the inventory keeps. */
  private copiesEdit(): Pick<UnitEdit, 'number' | 'base' | 'sevenStar' | 'nv' | 'ex' | 'nvPlusEx'> {
    const base: Record<string, number> = {};
    const ex = [0, 0, 0, 0];
    const nvPlusEx = [0, 0, 0, 0];
    let number = 0;
    for (const { rarity, key, ex: level } of this.rarities) {
      const count = num(this.copies[key] ?? 0);
      if (level !== undefined) {
        ex[level] += count;
        if (rarity === 'NV+') nvPlusEx[level] = count;
      } else if (count && rarity !== '7') {
        base[rarity] = count;
        number += count;
      }
    }
    const nv = ex.reduce((sum, n) => sum + n, 0);
    return {
      number,
      base,
      sevenStar: num(this.copies['7'] ?? 0),
      nv,
      ex,
      nvPlusEx,
    };
  }

  /** Which fields the dialog shows. */
  protected canEdit(field: 'nv' | 'sevenStar' | 'number' | 'stmr' | 'tmr' | 'nvExtras' | 'moogles'): boolean {
    const unit = this.unit();
    if (!unit) return false;
    const max = String(unit.max_rarity);
    switch (field) {
      case 'nv':
      case 'nvExtras':
        return max === 'NV';
      case 'sevenStar':
        return max === '7' || isNVA(unit);
      case 'number':
        return Number(unit.min_rarity) < 7;
      case 'tmr':
        return !!this.tmr()[unit.id];
      case 'stmr':
        return !!this.stmr()[unit.id] && is7StarOrNV(unit);
      case 'moogles':
        return !!this.tmr()[unit.id];
      default:
        return true;
    }
  }
}

function emptyEdit(): UnitEdit {
  return { number: 0, base: {}, sevenStar: 0, nv: 0, ex: [0, 0, 0, 0], nvPlusEx: [0, 0, 0, 0], fragments: 0, tmrMoogles: '' };
}

import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Item } from '../../../game/helpers/item';
import { ItemList } from './item-list';

const sword = { id: '1', name: 'Excalibur', type: 'sword', calculatedValue: 120.4 } as Item;
const cap = { id: '2', name: 'Cap', type: 'hat', calculatedValue: 12 } as Item;

describe('ItemList', () => {
  it('shows the value of the stat asked and the count owned, and emits the item picked', () => {
    const fixture = TestBed.createComponent(ItemList);
    fixture.componentRef.setInput('items', [sword, cap]);
    fixture.componentRef.setInput('stat', 'atk');
    fixture.componentRef.setInput('owned', (item: Item) => (item === sword ? 2 : 0));
    fixture.componentRef.setInput('selected', sword);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const rows = page.querySelectorAll<HTMLButtonElement>('.row');
    expect(rows.length).toBe(2);
    expect(rows[0].getAttribute('aria-pressed')).toBe('true');
    expect(rows[0].querySelector('.cell')?.textContent).toContain('120');
    expect(rows[0].querySelector('.owned')?.textContent).toContain('2');
    let picked: Item | undefined;
    fixture.componentInstance.picked.subscribe((item) => (picked = item));
    rows[1].click();
    expect(picked).toBe(cap);
  });

  it('has no value column when no stat is asked', () => {
    const fixture = TestBed.createComponent(ItemList);
    fixture.componentRef.setInput('items', [sword]);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.cell')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.owned')).toBeNull();
  });
});

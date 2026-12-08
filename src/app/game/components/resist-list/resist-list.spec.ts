import { TestBed } from '@angular/core/testing';
import { ResistList } from './resist-list';

describe('ResistList', () => {
  it('draws the elements and then the ailments, grouped by value, with the bonus in green', async () => {
    const fixture = TestBed.createComponent(ResistList);
    fixture.componentRef.setInput('resist', [
      { name: 'fire', percent: 50 },
      { name: 'ice', percent: 50 },
      { name: 'blind', percent: 30 },
    ]);
    fixture.componentRef.setInput('bonus', [{ name: 'blind', percent: 10 }]);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const rows = [...page.querySelectorAll('.groups')];
    expect(rows.map((row) => row.querySelectorAll('.value').length)).toEqual([2, 1]);
    expect(rows.map((row) => row.textContent?.replace(/\s+/g, ''))).toEqual(['50%', '30%']);
    expect(rows[0].querySelector('.bonus')).toBeNull();
    expect(rows[1].querySelector('.bonus')?.textContent).toBe('30%');
  });

  it('draws nothing without resistances', async () => {
    const fixture = TestBed.createComponent(ResistList);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.groups')).toBeNull();
  });
});

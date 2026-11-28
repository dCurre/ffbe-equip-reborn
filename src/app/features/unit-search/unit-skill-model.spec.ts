import type { SkillUnit } from './unit-search-model';
import { ifUsedAfter } from './unit-skill-model';

describe('ifUsedAfter', () => {
  const unit = {
    actives: [{ id: '10', name: 'Dance +2', effects: [] }],
    magics: [{ id: '20', name: 'Fira', effects: [] }],
  } as unknown as SkillUnit;

  it('names the skills of the unit, also the magics, from ids written as numbers', () => {
    const refs = [
      { id: 10, name: 'Dance' },
      { id: 20, name: 'Fira' },
    ];
    expect(ifUsedAfter(refs, unit)).toBe('If used after Dance +2, Fira');
  });

  it('takes the name of the reference for a skill the unit does not list, once', () => {
    const refs = [
      { id: 30, name: 'Step' },
      { id: 31, name: 'Step' },
    ];
    expect(ifUsedAfter(refs, unit)).toBe('If used after Step');
  });
});

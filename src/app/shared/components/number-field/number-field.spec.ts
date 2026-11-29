import { withinLimits } from './number-field';

describe('withinLimits', () => {
  const typed = (value: string, min?: number, max?: number) => {
    const field = { value } as HTMLInputElement;
    return [withinLimits(field, min, max), field.value];
  };

  it('brings a value within the limits, in the field too', () => {
    expect(typed('-50', 0)).toEqual(['0', '0']);
    expect(typed('0', 1)).toEqual(['1', '1']);
    expect(typed('150', 0, 99)).toEqual(['99', '99']);
  });

  it('leaves the other values and an empty field as typed', () => {
    for (const value of ['', '0', '12', '1.5', '99']) expect(typed(value, 0, 99)).toEqual([value, value]);
    expect(typed('', 1)).toEqual(['', '']);
    expect(typed('-50')).toEqual(['-50', '-50']);
  });
});

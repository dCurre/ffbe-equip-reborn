import { TestBed } from '@angular/core/testing';
import { Legacy } from './legacy';
import { StaticData } from './static-data';

describe('Legacy', () => {
  it('gives the old values of a reworked skill or item, and nothing for the others', async () => {
    const get = () => Promise.resolve({ skills: { '20200': { effects: [{ effect: null, desc: 'old Firaga' }], mpCost: 20 } }, items: { '402001300': { def: 53 } } });
    TestBed.configureTestingModule({ providers: [{ provide: StaticData, useValue: { get } }] });
    const service = TestBed.inject(Legacy);
    await get();
    expect(service.skill('20200')).toEqual(['old Firaga', '20 MP']);
    expect(service.item(402001300)).toEqual({ def: 53 });
    expect(service.skill('1')).toEqual([]);
  });
});

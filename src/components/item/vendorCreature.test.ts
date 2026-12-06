import { describe, expect, it } from 'vitest';
import { vendorCreatureWithRecordedLocation } from './vendorCreature';

describe('vendorCreatureWithRecordedLocation', () => {
  it('selects the record with a real spawn over an earlier duplicate-name alias', () => {
    const result = vendorCreatureWithRecordedLocation([
      { id: '800424', name: 'Al Azrae', spawns: [] },
      { id: '1000325', name: 'Al Azrae', spawns: [{ id: 'spawn-altdorf' }] },
      { id: '1000329', name: 'Venel', spawns: [{ id: 'spawn-city' }] },
    ]);

    expect(result).toMatchObject({ id: '1000325', name: 'Al Azrae' });
  });

  it('retains the first candidate when no location is recorded', () => {
    const first = { id: '1', name: 'Unknown vendor', spawns: [] };
    expect(vendorCreatureWithRecordedLocation([first])).toBe(first);
    expect(vendorCreatureWithRecordedLocation([])).toBeUndefined();
  });
});

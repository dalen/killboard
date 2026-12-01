import { describe, expect, it } from 'vitest';
import {
  getInstanceRunFamily,
  isLostValeComplete,
} from './instanceRunFamilies';

describe('getInstanceRunFamily', () => {
  it('finds a family by any of its instance ids, string or number', () => {
    expect(getInstanceRunFamily('63')?.key).toBe('gunbad');
    expect(getInstanceRunFamily(153)?.key).toBe('altdorf-sewers');
  });

  it('finds a family by its key', () => {
    expect(getInstanceRunFamily('bastion-stair')?.name).toBe('Bastion Stair');
  });

  it('returns undefined for instances outside a family', () => {
    expect(getInstanceRunFamily('260')).toBeUndefined();
  });
});

describe('isLostValeComplete', () => {
  const nkari = { completed: true, encounter: { name: "N'Kari" } };

  it("is complete once N'Kari is defeated in Lost Vale", () => {
    expect(isLostValeComplete('260', [nkari])).toBe(true);
    expect(
      isLostValeComplete(260, [{ ...nkari, encounter: { name: 'Nkari' } }]),
    ).toBe(true);
  });

  it("is not complete without a completed N'Kari encounter", () => {
    expect(isLostValeComplete('260', [{ ...nkari, completed: false }])).toBe(
      false,
    );
    expect(
      isLostValeComplete('260', [
        { completed: true, encounter: { name: 'Sarth' } },
      ]),
    ).toBe(false);
    expect(
      isLostValeComplete('260', [{ completed: true, encounter: null }]),
    ).toBe(false);
  });

  it('only applies to Lost Vale', () => {
    expect(isLostValeComplete('63', [nkari])).toBe(false);
  });
});

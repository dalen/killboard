import { describe, expect, it } from 'vitest';
import { Career } from '@/__generated__/graphql';
import { getCareerRealm } from './careerRealm';
import { formatKillTime } from './killTime';

describe('getCareerRealm', () => {
  it('puts Order careers in order and the rest in destruction', () => {
    expect(getCareerRealm(Career.WitchHunter)).toBe('order');
    expect(getCareerRealm(Career.Archmage)).toBe('order');
    expect(getCareerRealm(Career.WitchElf)).toBe('destruction');
    expect(getCareerRealm(Career.Choppa)).toBe('destruction');
  });

  it('has 12 careers on each side', () => {
    const realms = Object.values(Career).map(getCareerRealm);
    expect(realms.filter((realm) => realm === 'order')).toHaveLength(12);
    expect(realms.filter((realm) => realm === 'destruction')).toHaveLength(12);
  });
});

describe('formatKillTime', () => {
  // 2026-07-01 22:30:15 UTC is 2026-07-02 00:30:15 in Altdorf (CEST, UTC+2).
  const summer = new Date('2026-07-01T22:30:15Z');
  // 2026-01-15 23:05:00 UTC is 2026-01-16 00:05:00 in Altdorf (CET, UTC+1).
  const winter = new Date('2026-01-15T23:05:00Z');

  it('formats Altdorf dates as YYYY-MM-DD in server time', () => {
    expect(formatKillTime(summer, 'altdorf', 'date')).toBe('2026-07-02');
    expect(formatKillTime(winter, 'altdorf', 'date')).toBe('2026-01-16');
  });

  it('formats Altdorf times as 24-hour HH:mm:ss across DST', () => {
    expect(formatKillTime(summer, 'altdorf', 'time')).toBe('00:30:15');
    expect(formatKillTime(winter, 'altdorf', 'time')).toBe('00:05:00');
  });
});

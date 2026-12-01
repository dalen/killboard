import { describe, expect, it } from 'vitest';
import {
  Career,
  KillDamageSourceType,
  QuestRepeatableType,
} from '@/__generated__/graphql';
import type { MapSetup } from '@/__generated__/graphql';
import { CreatureTitle } from '@/__generated__/schema-types';
import {
  careerIcon,
  creatureTitleIcon,
  creatureTitleLabel,
  formatApiDuration,
  hasUsableMapSetup,
  isPercentage,
  isPlayerFacingZone,
  killDamageText,
  questTypeIcon,
  variablesFromCursor,
} from './utils';

describe('formatApiDuration', () => {
  it('formats ISO 8601 durations from the API', () => {
    expect(formatApiDuration('PT1H30M')).toBe('1 hour 30 minutes');
    expect(formatApiDuration('PT45S')).toBe('45 seconds');
    expect(formatApiDuration('P1DT2H')).toBe('1 day 2 hours');
  });

  it('formats millisecond numbers', () => {
    expect(formatApiDuration(90_000)).toBe('1 minute 30 seconds');
  });

  it('returns a dash for missing, malformed or negative values', () => {
    expect(formatApiDuration(null)).toBe('—');
    expect(formatApiDuration(undefined)).toBe('—');
    expect(formatApiDuration('01:30:00')).toBe('—');
    expect(formatApiDuration(-1)).toBe('—');
    expect(formatApiDuration(Number.NaN)).toBe('—');
  });
});

const setup = (overrides: Partial<MapSetup> = {}): MapSetup => ({
  id: '1',
  nwCornerX: 0,
  nwCornerY: 0,
  seCornerX: 100,
  seCornerY: 100,
  ...overrides,
});

describe('hasUsableMapSetup', () => {
  it('accepts a setup whose SE corner is below and right of the NW corner', () => {
    expect(hasUsableMapSetup(setup())).toBe(true);
  });

  it('rejects missing, inverted, empty or non-finite setups', () => {
    expect(hasUsableMapSetup(null)).toBe(false);
    expect(hasUsableMapSetup(undefined)).toBe(false);
    expect(hasUsableMapSetup(setup({ seCornerX: 0 }))).toBe(false);
    expect(hasUsableMapSetup(setup({ seCornerY: -5 }))).toBe(false);
    expect(hasUsableMapSetup(setup({ nwCornerX: Number.NaN }))).toBe(false);
  });
});

describe('isPlayerFacingZone', () => {
  it('hides zones with "test" as a word in their name', () => {
    expect(isPlayerFacingZone('Test Zone')).toBe(false);
    expect(isPlayerFacingZone('rvr test')).toBe(false);
  });

  it('keeps zones that only contain "test" inside a longer word', () => {
    expect(isPlayerFacingZone('Contested Lands')).toBe(true);
    expect(isPlayerFacingZone('Praag')).toBe(true);
  });

  it('treats a missing name as not player facing', () => {
    expect(isPlayerFacingZone(null)).toBe(false);
    expect(isPlayerFacingZone(undefined)).toBe(false);
  });
});

describe('careerIcon', () => {
  it('maps careers to their icon paths', () => {
    expect(careerIcon(Career.WitchElf)).toBe('/images/icons/witch-elf.png');
    expect(careerIcon(Career.IronBreaker)).toBe(
      '/images/icons/ironbreaker.png',
    );
  });

  it('falls back to the hidden icon for unknown careers', () => {
    expect(careerIcon('NOT_A_CAREER' as Career)).toBe(
      '/images/icons/hidden.png',
    );
  });
});

describe('variablesFromCursor', () => {
  it('pages forward with first/after', () => {
    expect(variablesFromCursor('after', 'abc', 25)).toEqual({
      after: 'abc',
      before: undefined,
      first: 25,
      last: undefined,
    });
  });

  it('pages backward with last/before', () => {
    expect(variablesFromCursor('before', 'abc', 25)).toEqual({
      after: undefined,
      before: 'abc',
      first: undefined,
      last: 25,
    });
  });
});

describe('isPercentage', () => {
  it('returns a percent sign for percentage stats only', () => {
    expect(isPercentage('BLOCK')).toBe('%');
    expect(isPercentage('OUTGOING_DAMAGE')).toBe('%');
    expect(isPercentage('STRENGTH')).toBe('');
  });
});

describe('killDamageText', () => {
  it('names fall damage and auto attacks', () => {
    expect(
      killDamageText({ damageType: KillDamageSourceType.FallDamage }),
    ).toBe('Fall Damage');
    expect(killDamageText({ damageType: KillDamageSourceType.Other })).toBe(
      'Auto Attack',
    );
  });

  it('uses the ability name, or "Unknown" without one', () => {
    expect(
      killDamageText({
        ability: { name: 'Fireball' },
        damageType: KillDamageSourceType.Ability,
      }),
    ).toBe('Fireball');
    expect(
      killDamageText({
        ability: null,
        damageType: KillDamageSourceType.Ability,
      }),
    ).toBe('Unknown');
    expect(
      killDamageText({
        ability: { name: '' },
        damageType: KillDamageSourceType.Ability,
      }),
    ).toBe('Unknown');
  });
});

describe('questTypeIcon', () => {
  const flags = {
    isGroup: false,
    isPlayerKill: false,
    isRvR: false,
    isTome: false,
    isTravel: false,
  };

  it('prefers player kill, then group RvR, then RvR', () => {
    expect(
      questTypeIcon(
        { ...flags, isGroup: true, isPlayerKill: true, isRvR: true },
        QuestRepeatableType.None,
      ),
    ).toBe('quest_rvr.png');
    expect(
      questTypeIcon(
        { ...flags, isGroup: true, isRvR: true },
        QuestRepeatableType.None,
      ),
    ).toBe('quest_rvr3.png');
    expect(
      questTypeIcon({ ...flags, isRvR: true }, QuestRepeatableType.None),
    ).toBe('quest_rvr2.png');
  });

  it('uses travel and tome icons', () => {
    expect(
      questTypeIcon({ ...flags, isTravel: true }, QuestRepeatableType.None),
    ).toBe('quest_travel.png');
    expect(
      questTypeIcon({ ...flags, isTome: true }, QuestRepeatableType.None),
    ).toBe('quest_tome.png');
  });

  it('marks repeatable quests blue and others green', () => {
    expect(questTypeIcon(flags, QuestRepeatableType.Weekly)).toBe(
      'quest_blue.png',
    );
    expect(questTypeIcon(flags, QuestRepeatableType.None)).toBe(
      'quest_green.png',
    );
  });
});

describe('creatureTitleIcon', () => {
  it('maps service titles to corner icons', () => {
    expect(creatureTitleIcon(CreatureTitle.Healer)).toBe(
      '/images/icons/healing.png',
    );
    expect(creatureTitleIcon(CreatureTitle.ArmorMerchant)).toBe(
      '/images/corner_icons/ea_icon_corner_merchant.png',
    );
    expect(creatureTitleIcon(CreatureTitle.CareerTrainer)).toBe(
      '/images/corner_icons/ea_icon_corner_training.png',
    );
    expect(creatureTitleIcon(CreatureTitle.Herald)).toBe(
      '/images/corner_icons/ea_icon_corner_guild.png',
    );
    expect(creatureTitleIcon(CreatureTitle.DogofWar)).toBe(
      '/images/corner_icons/ea_icon_corner_rvr.png',
    );
  });

  it('returns null for no title or titles without an icon', () => {
    expect(creatureTitleIcon(null)).toBeNull();
    expect(creatureTitleIcon(CreatureTitle.None)).toBeNull();
    expect(creatureTitleIcon(CreatureTitle.Butcher)).toBeNull();
  });
});

describe('creatureTitleLabel', () => {
  it('turns enum values into title case', () => {
    expect(creatureTitleLabel(CreatureTitle.ArmorMerchant)).toBe(
      'Armor Merchant',
    );
  });

  it('splits words the enum glued to "OF"', () => {
    expect(creatureTitleLabel(CreatureTitle.AltarofKhaineGuard)).toBe(
      'Altar Of Khaine Guard',
    );
    expect(creatureTitleLabel(CreatureTitle.DogofWar)).toBe('Dog Of War');
  });

  it('returns an empty string for no title', () => {
    expect(creatureTitleLabel(null)).toBe('');
    expect(creatureTitleLabel(CreatureTitle.None)).toBe('');
  });
});

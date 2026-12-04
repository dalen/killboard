import { describe, expect, it } from 'vitest';
import { dedupeSetsByMembership } from './gearPreviewSetMembership';

describe('armour set aliases', () => {
  it('merges duplicate entries only when every member item ID matches', () => {
    const source = [
      {
        id: 'braggart',
        name: 'Braggart',
        membershipIds: ['body-a', 'boots-a'],
      },
      {
        id: 'braggart-alias',
        name: 'Braggart Alias',
        membershipIds: ['boots-a', 'body-a'],
      },
      {
        id: 'decimator',
        name: 'Decimator',
        membershipIds: ['body-b', 'boots-b'],
      },
    ];

    expect(dedupeSetsByMembership(source)).toEqual([
      {
        ...source[0],
        aliases: ['braggart', 'braggart-alias'],
      },
      {
        ...source[2],
        aliases: ['decimator'],
      },
    ]);
  });
});

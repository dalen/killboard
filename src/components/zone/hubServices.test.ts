import { describe, expect, it } from 'vitest';
import { creatureSpawnsInZone, hubNpcs } from '@/components/zone/hubServices';
import type { HubNpc } from '@/components/zone/hubServices';
import { CreatureTitle, Realm } from '@/__generated__/graphql';

const npc = (
  name: string,
  x: number,
  y: number,
  overrides: Partial<HubNpc> = {},
): HubNpc => ({
  key: name,
  creatureId: name,
  name,
  title: CreatureTitle.Healer,
  realm: Realm.Order,
  position: { x, y },
  questGiver: false,
  ...overrides,
});

// Kadrin Valley's Kazad Gromar and Hungry Troll Pub, and a Destruction hub
// close to Kazad Gromar.
const kazadGromar = { position: { x: 10931, y: 11061 }, realm: Realm.Order };
const hungryTrollPub = { position: { x: 15136, y: 43146 }, realm: Realm.Order };
const orcCamp = { position: { x: 13000, y: 11061 }, realm: Realm.Destruction };
const hubs = [kazadGromar, hungryTrollPub, orcCamp];

const names = (npcs: HubNpc[]): string[] => npcs.map((n) => n.name);

describe('hubNpcs', () => {
  it("keeps the hub's service NPCs and leaves out other hubs'", () => {
    const npcs = [
      npc('Gimlin Wazzok', 11500, 12000),
      npc('Karon Vigridson', 13500, 9000, {
        title: CreatureTitle.KillCollector,
      }),
      npc('Molaga Barsdotr', 15200, 43100),
    ];
    expect(names(hubNpcs(kazadGromar, hubs, npcs))).toEqual([
      'Gimlin Wazzok',
      'Karon Vigridson',
    ]);
  });

  it("only counts hubs of the NPC's realm as nearer", () => {
    // Nearer the Destruction camp, but an Order NPC.
    const npcs = [npc('Aldin Mildarm', 12800, 11061)];
    expect(names(hubNpcs(kazadGromar, hubs, npcs))).toEqual(['Aldin Mildarm']);
    expect(hubNpcs(orcCamp, hubs, npcs)).toEqual([]);
  });

  it('leaves out NPCs that are too far away or not service NPCs', () => {
    const npcs = [
      npc('Far Away', 30000, 11061),
      npc('Some Dwarf', 11000, 11000, { title: null }),
      npc('Guard', 11000, 11000, { title: CreatureTitle.Guard }),
    ];
    expect(hubNpcs(kazadGromar, hubs, npcs)).toEqual([]);
  });

  it('keeps the quest giver wherever it is', () => {
    const npcs = [
      npc('Skoragrin Drokison', 40000, 40000, {
        title: null,
        questGiver: true,
      }),
    ];
    expect(names(hubNpcs(kazadGromar, hubs, npcs))).toEqual([
      'Skoragrin Drokison',
    ]);
  });
});

describe('creatureSpawnsInZone', () => {
  it('lists each spawn in the zone and marks the quest giver', () => {
    const npcs = creatureSpawnsInZone(
      [
        {
          id: '1',
          name: 'Skoragrin Drokison',
          title: CreatureTitle.RallyMaster,
          realm: Realm.Order,
          spawns: [
            { position: { zoneId: 9, x: 1, y: 2 } },
            { position: { zoneId: 3, x: 5, y: 6 } },
          ],
        },
      ],
      '9',
      'Skoragrin Drokison',
    );
    expect(npcs).toEqual([
      {
        key: 'npc-1-0',
        creatureId: '1',
        name: 'Skoragrin Drokison',
        title: CreatureTitle.RallyMaster,
        realm: Realm.Order,
        position: { x: 1, y: 2 },
        questGiver: true,
      },
    ]);
  });
});

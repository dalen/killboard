import { CreatureTitle } from '@/__generated__/graphql';
import type { Realm } from '@/__generated__/graphql';

/**
 * The service NPCs a chapter hub or warcamp can have, and the game's map
 * icon for each (see mapIcons.ts). The API lists a hub's services but not
 * where its NPCs stand, so they are found among the zone's creatures by title.
 */
export const SERVICE_ICONS: Partial<Record<CreatureTitle, number>> = {
  [CreatureTitle.RallyMaster]: 34,
  [CreatureTitle.Healer]: 27,
  [CreatureTitle.FlightMaster]: 23,
  [CreatureTitle.KeepFlightMaster]: 23,
  [CreatureTitle.KillCollector]: 18,
  [CreatureTitle.Trainer]: 20,
  [CreatureTitle.CareerTrainer]: 20,
  [CreatureTitle.RenownTrainer]: 20,
  [CreatureTitle.ApprenticeRenownTrainer]: 20,
  [CreatureTitle.Merchant]: 19,
  [CreatureTitle.CraftSupplyMerchant]: 19,
  [CreatureTitle.Quartermaster]: 19,
  [CreatureTitle.SiegeWeaponMerchant]: 19,
  [CreatureTitle.RenownGearMerchant]: 19,
  [CreatureTitle.EliteRenownGearMerchant]: 19,
  [CreatureTitle.UpgradeMerchant]: 19,
  [CreatureTitle.Auctioneer]: 22,
  [CreatureTitle.Banker]: 24,
  [CreatureTitle.VaultKeeper]: 24,
  [CreatureTitle.GuildRegistrar]: 26,
};

export const SERVICE_TITLES = Object.keys(SERVICE_ICONS) as CreatureTitle[];

/** QuestAvailable-Green, as the game marks an NPC with a quest. */
export const QUEST_GIVER_ICON = 3;

/** A spawn of a service NPC or quest giver, in its zone's world coordinates. */
export type HubNpc = {
  /** Unique per spawn. */
  key: string;
  creatureId: string;
  name: string;
  title: CreatureTitle | null;
  realm: Realm | null;
  position: { x: number; y: number };
  questGiver: boolean;
};

type Hub = { position: { x: number; y: number }; realm?: Realm | null };

type CreatureWithSpawns = {
  id: string;
  name: string;
  title?: CreatureTitle | null;
  realm?: Realm | null;
  spawns: readonly { position: { zoneId: number; x: number; y: number } }[];
};

/** One HubNpc per spawn of the creatures in the given zone. */
export const creatureSpawnsInZone = (
  creatures: readonly CreatureWithSpawns[],
  zoneId: string,
  questGiverName?: string | null,
): HubNpc[] =>
  creatures.flatMap((creature) =>
    creature.spawns
      .filter((spawn) => String(spawn.position.zoneId) === zoneId)
      .map((spawn, index) => ({
        key: `npc-${creature.id}-${index}`,
        creatureId: creature.id,
        name: creature.name,
        title: creature.title ?? null,
        realm: creature.realm ?? null,
        position: { x: spawn.position.x, y: spawn.position.y },
        questGiver: questGiverName != null && creature.name === questGiverName,
      })),
  );

const realmsMatch = (
  a: Realm | null | undefined,
  b: Realm | null | undefined,
): boolean => a == null || b == null || a === b;

const distance = (a: Hub, b: HubNpc): number =>
  Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);

/**
 * The NPCs that belong to a hub: those of its realm within maxDistance world
 * units that are nearer to it than to any other hub of their realm. A zone's
 * hubs sit far apart, and a hub's NPCs stand within a few thousand units of
 * its map point. Quest givers are kept wherever they are.
 */
export const hubNpcs = (
  hub: Hub,
  hubs: readonly Hub[],
  npcs: readonly HubNpc[],
  maxDistance = 5000,
): HubNpc[] =>
  npcs.filter((npc) => {
    if (npc.questGiver) return true;
    if (npc.title == null || SERVICE_ICONS[npc.title] == null) return false;
    if (!realmsMatch(hub.realm, npc.realm)) return false;
    const own = distance(hub, npc);
    if (own > maxDistance) return false;
    return hubs.every(
      (other) =>
        other === hub ||
        !realmsMatch(other.realm, npc.realm) ||
        distance(other, npc) >= own,
    );
  });

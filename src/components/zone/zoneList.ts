/**
 * The open-world zones, grouped the way the game's campaign is laid out.
 * The API has no query that lists zones, so this is maintained by hand.
 * Names are only used for the index; the zone page shows the API's name.
 */
export type ZoneListEntry = { id: string; name: string };

export type ZonePairing = {
  key: 'greenskinDwarf' | 'chaosEmpire' | 'darkElfHighElf';
  /** Zones per tier; tier 4 lists the order, middle and destruction zones. */
  tiers: { tier: 1 | 2 | 3 | 4; zones: ZoneListEntry[] }[];
  /** The pairing's other tier 4 zones, outside its campaign's front. */
  otherTier4: ZoneListEntry[];
  fortresses: ZoneListEntry[];
};

export const ZONE_PAIRINGS: ZonePairing[] = [
  {
    key: 'greenskinDwarf',
    tiers: [
      {
        tier: 1,
        zones: [
          { id: '6', name: 'Ekrund' },
          { id: '11', name: 'Mount Bloodhorn' },
        ],
      },
      {
        tier: 2,
        zones: [
          { id: '7', name: 'Barak Varr' },
          { id: '1', name: 'Marshes of Madness' },
        ],
      },
      {
        tier: 3,
        zones: [
          { id: '8', name: 'Black Fire Pass' },
          { id: '2', name: 'The Badlands' },
        ],
      },
      {
        tier: 4,
        zones: [
          { id: '9', name: 'Kadrin Valley' },
          { id: '5', name: 'Thunder Mountain' },
          { id: '3', name: 'Black Crag' },
        ],
      },
    ],
    otherTier4: [
      { id: '26', name: 'Cinderfall' },
      { id: '27', name: 'Death Peak' },
    ],
    fortresses: [
      { id: '10', name: 'Stonewatch' },
      { id: '4', name: "Butcher's Pass" },
    ],
  },
  {
    key: 'chaosEmpire',
    tiers: [
      {
        tier: 1,
        zones: [
          { id: '106', name: 'Nordland' },
          { id: '100', name: 'Norsca' },
        ],
      },
      {
        tier: 2,
        zones: [
          { id: '107', name: 'Ostland' },
          { id: '101', name: 'Troll Country' },
        ],
      },
      {
        tier: 3,
        zones: [
          { id: '108', name: 'Talabecland' },
          { id: '102', name: 'High Pass' },
        ],
      },
      {
        tier: 4,
        zones: [
          { id: '109', name: 'Reikland' },
          { id: '105', name: 'Praag' },
          { id: '103', name: 'Chaos Wastes' },
        ],
      },
    ],
    otherTier4: [{ id: '120', name: 'West Praag' }],
    fortresses: [
      { id: '110', name: 'Reikwald' },
      { id: '104', name: 'The Maw' },
    ],
  },
  {
    key: 'darkElfHighElf',
    tiers: [
      {
        tier: 1,
        zones: [
          { id: '206', name: 'Chrace' },
          { id: '200', name: 'The Blighted Isle' },
        ],
      },
      {
        tier: 2,
        zones: [
          { id: '207', name: 'Ellyrion' },
          { id: '201', name: 'The Shadowlands' },
        ],
      },
      {
        tier: 3,
        zones: [
          { id: '208', name: 'Saphery' },
          { id: '202', name: 'Avelorn' },
        ],
      },
      {
        tier: 4,
        zones: [
          { id: '209', name: 'Eataine' },
          { id: '205', name: 'Dragonwake' },
          { id: '203', name: 'Caledor' },
        ],
      },
    ],
    otherTier4: [{ id: '220', name: 'Isle of the Dead' }],
    fortresses: [
      { id: '210', name: 'Shining Way' },
      { id: '204', name: 'Fell Landing' },
    ],
  },
];

export const CAPITAL_CITIES: ZoneListEntry[] = [
  { id: '62', name: 'Karaz-a-Karak' },
  { id: '61', name: 'Karak Eight Peaks' },
  { id: '162', name: 'Altdorf' },
  { id: '161', name: 'The Inevitable City' },
];

const LISTED_ZONE_IDS = new Set(
  [
    ...ZONE_PAIRINGS.flatMap((pairing) => [
      ...pairing.tiers.flatMap(({ zones }) => zones),
      ...pairing.otherTier4,
      ...pairing.fortresses,
    ]),
    ...CAPITAL_CITIES,
  ].map((zone) => zone.id),
);

/** Whether the zone is on the zones index, and so worth linking to. */
export const isListedZone = (id: string | number): boolean =>
  LISTED_ZONE_IDS.has(String(id));

export type ZoneLocation = {
  pairing?: ZonePairing['key'];
  tier?: number;
  fortress?: boolean;
};

/** Where a zone sits in the campaign, if it is one of the listed zones. */
export const findZoneInCampaign = (id: string): ZoneLocation | undefined => {
  for (const pairing of ZONE_PAIRINGS) {
    for (const { tier, zones } of pairing.tiers) {
      if (zones.some((zone) => zone.id === id)) {
        return { pairing: pairing.key, tier };
      }
    }
    if (pairing.otherTier4.some((zone) => zone.id === id)) {
      return { pairing: pairing.key, tier: 4 };
    }
    if (pairing.fortresses.some((zone) => zone.id === id)) {
      return { pairing: pairing.key, tier: 4, fortress: true };
    }
  }
  return undefined;
};

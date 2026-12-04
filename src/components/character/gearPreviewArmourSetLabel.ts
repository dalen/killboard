const sourceNameGroups = [
  { label: 'Braggart', names: ['Braggart'] },
  { label: 'Decimator', names: ['Decimator', "Decimator's"] },
  { label: 'Carnage', names: ['Set of Carnage', 'Carnage'] },
  { label: 'Challenger', names: ['Challenger', "Challenger's"] },
  { label: 'Tracker', names: ["Tracker's", 'Tracker'] },
  { label: 'Devastator', names: ["Devastator's", 'Devastator'] },
  { label: 'Duelist', names: ['Duelist'] },
  { label: 'Stalker', names: ["Stalker's", 'Stalker'] },
  { label: 'Conqueror', names: ["Conqueror's", 'Conqueror'] },
  { label: 'Dominator', names: ['Dominator'] },
  { label: 'Redeye', names: ['Redeye'] },
  { label: 'Bloodlord', names: ['Bloodlord'] },
  { label: 'Onslaught', names: ['Onslaught'] },
  { label: 'Vanquisher', names: ['Vanquisher'] },
  { label: 'Oppressor', names: ['Oppressor'] },
  { label: 'Sentinel', names: ["Sentinel's"] },
  { label: 'Invader', names: ["Invader's"] },
  { label: 'Darkpromise', names: ['Darkpromise'] },
  { label: 'Triumphant', names: ['Triumphant'] },
  { label: 'Victorious', names: ['Victorious'] },
  { label: 'Warlord', names: ["Warlord's", 'Warlord'] },
  { label: 'Annihilator', names: ["Annihilator's", 'Annihilator'] },
  { label: 'Beastlord', names: ['Beastlord'] },
  { label: 'City-Watch', names: ['City-Watch'] },
  { label: 'Holdfast', names: ['Holdfast'] },
  { label: "Hunter's", names: ["Hunter's"] },
  { label: 'Obliterator', names: ["Obliterator's", 'Obliterator'] },
  { label: 'Havoc', names: ['Set of Havoc', 'Havoc'] },
  { label: "Keeper's", names: ["Keeper's"] },
  { label: 'Mayhem', names: ['Set of Mayhem', 'Mayhem'] },
  { label: 'Protector', names: ["Protector's", 'Protector'] },
  { label: 'Ruin', names: ['Set of Ruin', 'Ruin'] },
  { label: 'Sovereign', names: ['Sovereign', "King's Ransom"] },
  { label: 'Tyrant', names: ['Tyrant'] },
  { label: 'Vale-Walker', names: ['Vale-Walker'] },
  { label: 'Mercenary', names: ['Mercenary'] },
  { label: 'Doomflayer', names: ['Doomflayer'] },
  { label: 'Warpforged', names: ['Warpforged'] },
  { label: "Firecaller's", names: ["Firecaller's"] },
  { label: "Guardian's", names: ["Guardian's"] },
  { label: "Waaaghbringa's", names: ["Waaaghbringa's"] },
  { label: "Defender's", names: ["Defender's"] },
  { label: "Inquisitor's", names: ["Inquisitor's"] },
  { label: "Painbringer's", names: ["Painbringer's"] },
  { label: 'Runerobes', names: ['Runerobes'] },
  { label: "Squig Calla's", names: ["Squig Calla's"] },
  { label: 'Sigmarite', names: ['Sigmarite'] },
];

const normalizeName = (name: string) =>
  name
    .trim()
    .replace(/^set of (?:the )?/i, '')
    .replace(/^.*?guardian['’]s kit of (?:the )?/i, '')
    .replace(/\bof the\b/gi, 'of')
    .replace(/['’]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();

const labelByAlias = new Map(
  sourceNameGroups.flatMap(({ label, names }) =>
    names.map((name) => [normalizeName(name), label] as const),
  ),
);

const aliases = [...labelByAlias].sort(
  ([left], [right]) => right.length - left.length,
);

const canonicalName = (name: string) => {
  const displayName = name
    .trim()
    .replace(/^set of (?:the )?/i, '')
    .replace(/^.*?guardian['’]s kit of (?:the )?/i, '')
    .trim();
  const cleaned = normalizeName(displayName);
  const exact = labelByAlias.get(cleaned);
  if (exact) return exact;

  for (const [alias, label] of aliases) {
    if (
      cleaned.startsWith(`${alias} `) ||
      cleaned.startsWith(`${alias}s `) ||
      cleaned.endsWith(` of ${alias}`)
    )
      return label;
  }

  const withoutGearSuffix = cleaned.replace(/\s+(?:kit|robes)$/i, '');
  return labelByAlias.get(withoutGearSuffix) ?? displayName;
};

/** Standardize API/client armour-set aliases using the shared client set names. */
export const armourSetDisplayLabel = (names: readonly string[]) =>
  names.length ? canonicalName(names[0]) : '';

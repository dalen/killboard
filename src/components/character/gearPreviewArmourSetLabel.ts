const progressionLabels = [
  'Braggart / Decimator',
  'Carnage',
  'Challenger',
  'Tracker',
  'Devastator / Duelist',
  'Stalker',
  'Conqueror / Dominator',
  'Redeye',
  'Bloodlord',
  'Onslaught',
  'Vanquisher / Oppressor',
  'Sentinel',
  'Invader',
  'Darkpromise',
  'Triumphant / Victorious',
  'Warlord',
];

const labelByName = new Map(
  progressionLabels.flatMap((label) =>
    label.split(' / ').map((name) => [name.toLowerCase(), label] as const),
  ),
);

export const armourSetDisplayLabel = (names: readonly string[]) => {
  const displayNames = names
    .flatMap((name) => name.split('/'))
    .map((name) =>
      name
        .trim()
        .replace(/^.*?Guardian's Kit of (?:the )?/i, '')
        .replace(/^Set of (?:the )?/i, '')
        .trim(),
    )
    .filter((name) => name && !/Guardian's Kit|\bSet of\b/i.test(name))
    .map((name) => {
      const familyName = name
        .replace(/^.*?Guardian['’]s Kit of (?:the )?/i, '')
        .replace(/\s+Guardian Kit$/i, '')
        .replace(/['’]s$/i, '')
        .toLowerCase();
      return labelByName.get(familyName) ?? name;
    });
  return [...new Set(displayNames)].join(' / ') || names[0] || '';
};

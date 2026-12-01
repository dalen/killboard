const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = JSON.parse(
  fs.readFileSync(
    path.join(
      root,
      'public/gear-preview/figleaf-character-art-colors-source.json',
    ),
    'utf8',
  ),
);
const defaults = JSON.parse(
  fs.readFileSync(
    path.join(root, 'scripts/data/figleaf-character-art-defaults.v1.json'),
    'utf8',
  ),
);
const looks = JSON.parse(
  fs.readFileSync(path.join(root, 'public/gear-preview/looks.json'), 'utf8'),
);
const parts = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/figleaf-appearance.json'),
    'utf8',
  ),
).parts;

if (!Array.isArray(source.arts) || !Array.isArray(looks.arts))
  throw new Error('Expected source art and playable look arrays.');
const partNameById = new Map(
  Object.entries(parts).map(([name, value]) => [
    value.id,
    name.replace(/\.figpart$/, ''),
  ]),
);
const partKind = (name, kind) => new RegExp(`_${kind}_`).test(`_${name}_`);
const packedRgba = (packed) => {
  const value = Number(packed) >>> 0;
  // DevAPI CharacterArtColorEntry stores packed bytes low-to-high as R, G, B, strength.
  return [
    value & 255,
    (value >>> 8) & 255,
    (value >>> 16) & 255,
    (value >>> 24) & 255,
  ];
};
const toHex = ([r, g, b]) =>
  `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;

const output = {
  source: `${source.source}; FigurePart ids and appearance groups from local client-derived manifests`,
  generated: new Date().toISOString().slice(0, 10),
  arts: {},
};
for (const look of looks.arts) {
  const art = source.arts.find((entry) => entry.id === look.artId);
  if (!art)
    throw new Error(
      `Missing authoritative FigleafCharacterArts record ${look.artId} (${look.name}).`,
    );
  const choiceCount = art.partChoices.length;
  const palettes = art.colorChoices.map((choice, colorChoiceIndex) => {
    const entries = art.colorEntries.slice(
      choice.firstEntry,
      choice.firstEntry + choice.entryCount,
    );
    if (entries.length !== choice.entryCount)
      throw new Error(
        `ColorChoice ${colorChoiceIndex} is truncated for art ${look.artId}.`,
      );
    return {
      index: choiceCount + colorChoiceIndex,
      colorChoiceIndex,
      options: entries.map((entry, value) => {
        const diffuse = packedRgba(entry.diffuse);
        return {
          value,
          color: toHex(diffuse),
          diffuse,
          specular: packedRgba(entry.specular),
          availableAtCreation: entry.availableAtCreation,
        };
      }),
    };
  });
  const partPalettes = {};
  const sourcePartDefaults = new Map(
    (defaults.arts[String(look.artId)] ?? []).map((part) => [
      part.figurePartIndex,
      part,
    ]),
  );
  for (const figurePart of art.figureParts) {
    const part = partNameById.get(figurePart.figurePartIndex);
    if (!part) continue;
    const partDefaults = sourcePartDefaults.get(figurePart.figurePartIndex);
    if (!partDefaults)
      throw new Error(
        `Missing source dye defaults for art ${look.artId}, FigurePart ${figurePart.figurePartIndex} (${part}).`,
      );
    partPalettes[part] = {
      primary:
        figurePart.colorChoiceA < 0
          ? null
          : choiceCount + figurePart.colorChoiceA,
      secondary:
        figurePart.colorChoiceB < 0
          ? null
          : choiceCount + figurePart.colorChoiceB,
      defaultDiffuse: [
        ...packedRgba(partDefaults.diffuseA),
        ...packedRgba(partDefaults.diffuseB),
      ],
      defaultSpecular: [
        ...packedRgba(partDefaults.specularA),
        ...packedRgba(partDefaults.specularB),
      ],
    };
  }
  const colorForGroup = (kind) => {
    const selected = new Set(
      look.groups
        .filter((group) =>
          group.options.some((option) =>
            option.parts.some((part) => partKind(part, kind)),
          ),
        )
        .flatMap((group) =>
          group.options.flatMap((option) =>
            option.parts.filter((part) => partKind(part, kind)),
          ),
        ),
    );
    const indexes = new Set(
      [...selected].flatMap((part) => {
        const mapping = partPalettes[part];
        return mapping?.primary == null ? [] : [mapping.primary];
      }),
    );
    return indexes.size === 1 ? [...indexes][0] : null;
  };
  const skinPart = Object.keys(partPalettes).find(
    (part) => part === 'base_body_01',
  );
  const skinPaletteIndex = skinPart ? partPalettes[skinPart].primary : null;
  output.arts[String(look.artId)] = {
    hairPaletteIndex: colorForGroup('hair'),
    beardPaletteIndex: colorForGroup('beard'),
    skinPaletteIndex,
    palettes,
    partPalettes,
  };
}

fs.writeFileSync(
  path.join(root, 'public/gear-preview/appearance-palettes.json'),
  `${JSON.stringify(output)}\n`,
);
console.log(
  `Generated source-backed appearance palettes for ${Object.keys(output.arts).length} playable arts (${source.arts.length} source records).`,
);

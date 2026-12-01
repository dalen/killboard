const endpoint = 'https://production-api.waremu.com/graphql';
const heldSlots = ['MAIN_HAND', 'OFF_HAND', 'EITHER_HAND', 'RANGED_WEAPON'];
function buildQuery(where, values) {
  const variables = ['$first: Int!'];
  if (values.career) variables.push('$career: Career!');
  if (where.includes('$slots')) variables.push('$slots: [EquipSlot!]!');
  const careerArgument = values.career ? ', usableByCareer: $career' : '';
  return `query BesiegerFilterProbe(${variables.join(', ')}) {
  items(where: ${where}${careerArgument}, first: $first) {
    nodes { id name slot careerRestriction modelId }
    pageInfo { hasNextPage endCursor }
  }
}`;
}

async function probe(label, where, variables) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query: buildQuery(where, variables), variables }),
  });
  const payload = await response.json();
  return {
    label,
    status: response.status,
    errors: payload.errors?.map((error) => error.message) ?? [],
    rows: payload.data?.items?.nodes ?? [],
    hasNextPage: payload.data?.items?.pageInfo?.hasNextPage ?? null,
  };
}

async function main() {
  const cases = [
    [
      'Besieger names, all slots and careers',
      ['{ name: { contains: "Besieger" } }', { first: 50 }],
    ],
    [
      'Besieger names in held slots, all careers',
      [
        '{ name: { contains: "Besieger" }, slot: { in: $slots } }',
        { first: 50, slots: heldSlots },
      ],
    ],
    [
      'Ironbreaker Besieger held slots',
      [
        '{ name: { contains: "Besieger" }, slot: { in: $slots } }',
        { career: 'IRON_BREAKER', first: 50, slots: heldSlots },
      ],
    ],
    [
      'Witch Hunter Besieger held slots',
      [
        '{ name: { contains: "Besieger" }, slot: { in: $slots } }',
        { career: 'WITCH_HUNTER', first: 50, slots: heldSlots },
      ],
    ],
    [
      'Shadow Warrior Besieger held slots',
      [
        '{ name: { contains: "Besieger" }, slot: { in: $slots } }',
        { career: 'SHADOW_WARRIOR', first: 50, slots: heldSlots },
      ],
    ],
    [
      'Ironbreaker all held items',
      [
        '{ slot: { in: $slots } }',
        { career: 'IRON_BREAKER', first: 50, slots: heldSlots },
      ],
    ],
  ];
  const results = [];
  for (const [label, [where, variables]] of cases)
    results.push(await probe(label, where, variables));
  console.log(
    JSON.stringify(
      results.map(({ rows, ...result }) => ({
        ...result,
        count: rows.length,
        sample: rows.slice(0, 10),
      })),
      null,
      2,
    ),
  );
  if (results.some(({ status, errors }) => status !== 200 || errors.length))
    process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

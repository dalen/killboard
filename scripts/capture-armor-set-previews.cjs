const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const apiUrl = 'https://production-api.waremu.com/graphql/';
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4184';
const apiThrottleMs = 250;
let lastProductionApiRequest = 0;
const career = process.env.ARMOR_PREVIEW_CAREER ?? 'IRON_BREAKER';
const characterId = process.env.ARMOR_PREVIEW_CHARACTER_ID;
const background = process.env.ARMOR_PREVIEW_BACKGROUND ?? '#252525';
const facing = process.env.ARMOR_PREVIEW_FACING ?? 'front';
const zoomDelta = Number(process.env.ARMOR_PREVIEW_ZOOM_DELTA ?? -360);
const requestedSetIds = process.env.ARMOR_PREVIEW_SET_IDS
  ? process.env.ARMOR_PREVIEW_SET_IDS.split(',')
      .map((id) => id.trim())
      .filter(Boolean)
  : null;
const careerSlug = career.toLowerCase().replaceAll('_', '-');
const outputDirectory = path.resolve(
  process.env.ARMOR_PREVIEW_OUTPUT ??
    path.join(process.cwd(), 'public', 'armor-set-previews', careerSlug),
);
const publicRoot = path.resolve(process.cwd(), 'public');
if (!outputDirectory.startsWith(`${publicRoot}${path.sep}`))
  throw new Error('Armor preview output must be inside public/.');
const manifestPath = path.join(outputDirectory, 'manifest.json');
const priorManifest = fs.existsSync(manifestPath)
  ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  : undefined;

const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(process.cwd(), 'src', 'data', 'armorSetCatalogue.json'),
    'utf8',
  ),
);
const previewSlots = [
  'BACK',
  'BELT',
  'BODY',
  'BOOTS',
  'EVENT',
  'GLOVES',
  'HELM',
  'JEWELLERY1',
  'JEWELLERY2',
  'JEWELLERY3',
  'JEWELLERY4',
  'MAIN_HAND',
  'OFF_HAND',
  'POCKET1',
  'POCKET2',
  'RANGED_WEAPON',
  'SHOULDER',
  'STANDARD',
  'TROPHY1',
  'TROPHY2',
  'TROPHY3',
  'TROPHY4',
  'TROPHY5',
];
const slotRank = new Map(previewSlots.map((slot, index) => [slot, index]));
const toGearPreviewSlot = (slot) =>
  slot === 'EITHER_HAND' ? 'MAIN_HAND' : slot;

const queryApi = async (query, variables) => {
  const elapsed = Date.now() - lastProductionApiRequest;
  if (elapsed < apiThrottleMs)
    await new Promise((resolve) =>
      setTimeout(resolve, apiThrottleMs - elapsed),
    );
  lastProductionApiRequest = Date.now();
  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok)
    throw new Error(`Production API returned HTTP ${response.status}`);
  const payload = await response.json();
  if (payload.errors?.length)
    throw new Error(payload.errors.map((error) => error.message).join('; '));
  return payload.data;
};

const getCatalogueSourceIds = () => [
  ...new Set(
    catalogue.sets
      .flatMap((row) => row.itemIdsByCareer[career] ?? [])
      .filter((id) => id !== '0'),
  ),
];

const getAuthoritativeSets = async () => {
  const sourceIds = getCatalogueSourceIds();
  const foundSets = new Map();
  const seedBySetId = new Map();
  const priorSetsById = new Map(
    (priorManifest?.sets ?? []).map((set) => [set.id, set]),
  );
  let setIds =
    requestedSetIds ??
    priorManifest?.discoveredSetIds ??
    priorManifest?.sets?.map((record) => record.id);
  if (Array.isArray(setIds) && setIds.length) {
    for (const setId of setIds) {
      const seed = priorSetsById.get(setId)?.items?.find((item) => item.id)?.id;
      if (seed) seedBySetId.set(setId, seed);
    }
  } else {
    setIds = undefined;
  }
  const query = `query ArmorSetPreviewSourceItems($ids:[ID!]!,$first:Int!) {
    items(where:{id:{in:$ids}},first:$first) {
      nodes { id itemSet { id name level } }
    }
  }`;
  const needsSourceScan =
    !setIds ||
    setIds.some(
      (setId) =>
        !seedBySetId.has(setId) &&
        !isValidCachedImage(
          path.join(outputDirectory, `${setId}.png`),
          priorSetsById.get(setId),
        ),
    );
  if (needsSourceScan) {
    for (let offset = 0; offset < sourceIds.length; offset += 50) {
      const ids = sourceIds.slice(offset, offset + 50);
      const data = await queryApi(query, { ids, first: ids.length });
      for (const item of data.items?.nodes ?? [])
        if (item.itemSet) {
          seedBySetId.set(item.itemSet.id, item.id);
          foundSets.set(item.itemSet.id, item.itemSet);
        }
    }
    if (!setIds) setIds = [...foundSets.keys()].toSorted();
  }
  const missingSetIds = setIds.filter((id) => !foundSets.has(id));
  const unresolvedSetIds = setIds.filter(
    (id) =>
      !isValidCachedImage(
        path.join(outputDirectory, `${id}.png`),
        priorSetsById.get(id),
      ),
  );
  const missingSeeds = unresolvedSetIds.filter((id) => !seedBySetId.has(id));
  if (missingSeeds.length && needsSourceScan)
    throw new Error(
      `The production API did not return source item IDs for sets: ${missingSeeds.join(', ')}`,
    );
  if (
    !requestedSetIds &&
    !priorManifest?.sets?.length &&
    !priorManifest?.discoveredSetIds &&
    missingSetIds.length
  )
    throw new Error(
      `The production API did not return set IDs: ${missingSetIds.join(', ')}`,
    );
  const membershipFields =
    'itemSet { id name level items { id name slot modelId careerRestriction } }';
  const fetchMembership = async (setId) => {
    const data = await queryApi(
      `query ArmorSetPreviewMembership($id:ID!) { item(id:$id) { ${membershipFields} } }`,
      { id: seedBySetId.get(setId) },
    );
    const itemSet = data.item?.itemSet;
    if (!itemSet || itemSet.id !== setId)
      throw new Error(
        `The production API did not return authoritative membership for set ${setId}.`,
      );
    foundSets.set(setId, itemSet);
  };
  for (let offset = 0; offset < unresolvedSetIds.length; offset += 3) {
    const batch = unresolvedSetIds.slice(offset, offset + 3);
    if (batch.length === 1) {
      await fetchMembership(batch[0]);
      continue;
    }
    const variableDefinitions = batch
      .map((_, index) => `$id${index}:ID!`)
      .join(',');
    const fields = batch
      .map(
        (_, index) =>
          `set${index}:item(id:$id${index}) { ${membershipFields} }`,
      )
      .join('\n');
    try {
      const data = await queryApi(
        `query ArmorSetPreviewMembershipBatch(${variableDefinitions}) { ${fields} }`,
        Object.fromEntries(
          batch.map((setId, index) => [`id${index}`, seedBySetId.get(setId)]),
        ),
      );
      for (const [index, setId] of batch.entries()) {
        const itemSet = data[`set${index}`]?.itemSet;
        if (!itemSet || itemSet.id !== setId)
          throw new Error(
            `Batch omitted authoritative membership for set ${setId}.`,
          );
        foundSets.set(setId, itemSet);
      }
    } catch {
      for (const setId of batch) await fetchMembership(setId);
    }
  }
  return {
    setIds,
    sets: new Map(unresolvedSetIds.map((id) => [id, foundSets.get(id)])),
  };
};

const getCharacter = async () => {
  if (
    !characterId &&
    priorManifest?.career === career &&
    priorManifest.character?.career === career
  ) {
    return priorManifest.character;
  }
  const preferredCharacterId = characterId ?? priorManifest?.character?.id;
  const data = preferredCharacterId
    ? await queryApi(
        `query ArmorSetPreviewCharacter($id:ID!) {
          character(id:$id) { id gender career race }
        }`,
        { id: preferredCharacterId },
      )
    : await queryApi(
        `query ArmorSetPreviewCharacterForCareer($career:Career!) {
          characters(where:{careerLine:{eq:$career}},first:50) {
            nodes { id gender career race }
          }
        }`,
        { career },
      );
  const character = characterId
    ? data.character
    : priorManifest?.character?.id
      ? data.character
      : data.characters?.nodes?.find(
          (candidate) => candidate.career === career,
        );
  if (!character || character.career !== career)
    throw new Error(
      `No representative production character was returned for ${career}${preferredCharacterId ? ` (${preferredCharacterId})` : ''}.`,
    );
  return character;
};

const isValidCachedImage = (filename, record) => {
  try {
    if (!record || record.status === 'unavailable') return false;
    const bytes = fs.readFileSync(filename);
    const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    if (!bytes.subarray(0, 8).equals(pngSignature)) return false;
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    return (
      width === 640 &&
      height === 760 &&
      record.width === width &&
      record.height === height &&
      record.bytes === bytes.length
    );
  } catch {
    return false;
  }
};

const appearanceFingerprint = (character, set) => {
  const { items } = makeSetHash(character, set);
  return JSON.stringify({
    career,
    race: character.race ?? null,
    gender: character.gender,
    items: items.map(({ slot, modelId }) => [slot, modelId]),
  });
};

const makeSetHash = (character, set) => {
  const hash = new URLSearchParams({
    career,
    gender: character.gender === 'FEMALE' ? '2' : '1',
    identity: 'custom',
    backdrop: 'dark',
    animate: '0',
  });
  const members = set.items
    .filter(
      (item) =>
        previewSlots.includes(toGearPreviewSlot(item.slot)) &&
        (!item.careerRestriction.length ||
          item.careerRestriction.includes(career)),
    )
    .toSorted(
      (left, right) =>
        (slotRank.get(toGearPreviewSlot(left.slot)) ?? 99) -
        (slotRank.get(toGearPreviewSlot(right.slot)) ?? 99),
    );
  const usedSlots = new Set();
  const uniqueMembers = members.filter((item) => {
    const slot = toGearPreviewSlot(item.slot);
    if (usedSlots.has(slot)) return false;
    usedSlots.add(slot);
    return true;
  });
  for (const item of uniqueMembers)
    hash.set(`item_${toGearPreviewSlot(item.slot)}`, item.id);
  if (!uniqueMembers.length)
    throw new Error(`Set ${set.name} has no previewable API members.`);
  return { hash, items: uniqueMembers };
};

const captureSet = async (browser, character, set) => {
  const { hash, items } = makeSetHash(character, set);
  const expectedItemIds = new Set(items.map((item) => item.id));
  const loadedItemIds = new Set();
  const pageErrors = [];
  const failedRequests = [];
  let releaseItemsLoaded;
  const itemsLoaded = new Promise((resolve) => {
    releaseItemsLoaded = resolve;
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) => {
    if (request.failure()?.errorText !== 'net::ERR_ABORTED')
      failedRequests.push({
        url: request.url(),
        error: request.failure()?.errorText,
      });
  });
  page.on('response', async (response) => {
    if (!response.url().includes('/graphql')) return;
    try {
      const operation = response.request().postDataJSON();
      if (operation.operationName !== 'GetGearPreviewItems') return;
      const payload = await response.json();
      for (const id of payload.data?.items?.nodes?.map((item) => item.id) ?? [])
        loadedItemIds.add(id);
      if ([...expectedItemIds].every((id) => loadedItemIds.has(id)))
        releaseItemsLoaded();
      if (payload.errors?.length)
        failedRequests.push({
          url: response.url(),
          error: payload.errors.map((error) => error.message).join('; '),
        });
    } catch {
      // Ignore non-JSON or unrelated GraphQL responses.
    }
  });

  try {
    const url = `${baseUrl}/character/${character.id}/gear-preview#gearpreview=${hash.toString()}`;
    const response = await page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: 45_000,
    });
    if (response && response.status() >= 500)
      throw new Error(`Local Gear Preview returned HTTP ${response.status()}.`);
    await page.waitForSelector(
      '.gear-preview__scene-viewport[data-renderer="wartool"] canvas',
      { timeout: 60_000 },
    );
    await page.waitForSelector(
      '.gear-preview__scene-viewport [data-renderer-model*="/art/figures/"]',
      { timeout: 60_000 },
    );
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () =>
          reject(
            new Error(`Timed out loading API set members for ${set.name}.`),
          ),
        60_000,
      );
      itemsLoaded.then(
        () => {
          clearTimeout(timer);
          resolve();
        },
        (error) => {
          clearTimeout(timer);
          reject(error);
        },
      );
    });
    await page.waitForTimeout(1_800);

    const unavailable = await page
      .locator('.gear-preview__scene-viewport')
      .evaluate((element) =>
        [...element.querySelectorAll('small,[role="alert"]')]
          .map((entry) => entry.textContent?.trim() ?? '')
          .filter((text) =>
            /not in client assets|failed to load|missing.*figurepart/i.test(
              text,
            ),
          ),
      );
    if (unavailable.length)
      throw new Error(
        `Gear Preview reports missing appearance assets: ${unavailable.join(' | ')}`,
      );
    if (pageErrors.length || failedRequests.length)
      throw new Error(
        `Renderer page errors or failed requests: ${JSON.stringify({ pageErrors, failedRequests })}`,
      );

    await page.evaluate((captureBackground) => {
      const style = document.createElement('style');
      style.textContent = `
        .gear-preview__stage {
          box-sizing: border-box !important;
          background: ${captureBackground} !important;
          background-image: none !important;
          border: 0 !important;
          border-image: none !important;
          box-shadow: none !important;
        }
        .gear-preview__hint,
        .gear-preview__fullscreen-exit { display: none !important; }
      `;
      document.head.appendChild(style);
    }, background);
    await page.waitForTimeout(400);
    await page.getByRole('tab', { name: 'View', exact: true }).click();
    await page.getByRole('button', { name: 'Reset Camera' }).click();
    await page.waitForTimeout(600);
    const cameraViewport = page.locator('.gear-preview__scene-viewport canvas');
    const cameraBounds = await cameraViewport.boundingBox();
    if (!cameraBounds)
      throw new Error('Renderer canvas has no camera controls bounds.');
    await page.mouse.move(
      cameraBounds.x + cameraBounds.width / 2,
      cameraBounds.y + cameraBounds.height / 2,
    );
    await page.mouse.wheel(0, zoomDelta);
    await page.waitForTimeout(350);
    if (facing === 'rear') {
      const x = cameraBounds.x + cameraBounds.width / 2;
      const y = cameraBounds.y + cameraBounds.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + cameraBounds.width / 2, y, { steps: 16 });
      await page.mouse.up();
      await page.waitForTimeout(250);
    }

    fs.mkdirSync(outputDirectory, { recursive: true });
    const filename = `${set.id}.png`;
    const outputPath = path.join(outputDirectory, filename);
    const viewport = page.locator('.gear-preview__scene-viewport');
    const bounds = await viewport.boundingBox();
    if (!bounds)
      throw new Error('Rendered model viewport has no capture bounds.');
    const normalized = await page
      .locator('.gear-preview__scene-viewport canvas')
      .evaluate((source) => {
        const sourceCanvas = document.createElement('canvas');
        sourceCanvas.width = source.width;
        sourceCanvas.height = source.height;
        const sourceContext = sourceCanvas.getContext('2d', {
          willReadFrequently: true,
        });
        if (!sourceContext)
          throw new Error('Could not read the rendered model canvas.');
        sourceContext.drawImage(source, 0, 0);
        const { data } = sourceContext.getImageData(
          0,
          0,
          source.width,
          source.height,
        );
        let minX = source.width;
        let minY = source.height;
        let maxX = -1;
        let maxY = -1;
        for (let y = 0; y < source.height; y++) {
          for (let x = 0; x < source.width; x++) {
            if (data[(y * source.width + x) * 4 + 3] < 8) continue;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
        if (maxX < minX || maxY < minY)
          throw new Error('Renderer canvas had no visible character pixels.');

        const sourceBounds = {
          x: minX,
          y: minY,
          width: maxX - minX + 1,
          height: maxY - minY + 1,
        };
        const output = document.createElement('canvas');
        output.width = 640;
        output.height = 760;
        const context = output.getContext('2d');
        if (!context)
          throw new Error('Could not create a standardized preview canvas.');
        context.fillStyle = '#252525';
        context.fillRect(0, 0, output.width, output.height);
        const scale = Math.min(
          (output.height * 0.82) / sourceBounds.height,
          (output.width * 0.84) / sourceBounds.width,
        );
        const width = sourceBounds.width * scale;
        const height = sourceBounds.height * scale;
        context.drawImage(
          source,
          sourceBounds.x,
          sourceBounds.y,
          sourceBounds.width,
          sourceBounds.height,
          (output.width - width) / 2,
          (output.height - height) / 2,
          width,
          height,
        );
        return {
          dataUrl: output.toDataURL('image/png'),
          sourceSize: { width: source.width, height: source.height },
          sourceBounds,
          normalizedScale: scale,
        };
      });
    fs.writeFileSync(
      outputPath,
      Buffer.from(
        normalized.dataUrl.slice(normalized.dataUrl.indexOf(',') + 1),
        'base64',
      ),
    );
    const { size } = fs.statSync(outputPath);
    const rendererModel = await page
      .locator('.gear-preview__scene-viewport [data-renderer-model]')
      .getAttribute('data-renderer-model');
    await context.close();
    return {
      id: set.id,
      name: set.name,
      level: set.level,
      image: `/armor-set-previews/${careerSlug}/${filename}`,
      width: 640,
      height: 760,
      bytes: size,
      sourceSize: normalized.sourceSize,
      sourceBounds: normalized.sourceBounds,
      normalizedScale: normalized.normalizedScale,
      career,
      race: character.race ?? null,
      characterId: character.id,
      gender: character.gender,
      facing,
      background,
      zoomDelta,
      renderer: 'wartool',
      rendererModel,
      items: items.map(({ id, name, slot, modelId }) => ({
        id,
        name,
        slot,
        modelId,
      })),
      appearanceFingerprint: appearanceFingerprint(character, set),
    };
  } catch (error) {
    await context.close();
    throw error;
  }
};

(async () => {
  const { setIds: targetSetIds, sets } = await getAuthoritativeSets();
  const character = await getCharacter();
  if (
    priorManifest &&
    (priorManifest.schema !== 'emissaryx/armor-set-render-cache/1' ||
      priorManifest.career !== career ||
      priorManifest.character?.id !== character.id ||
      priorManifest.capture?.background !== background ||
      priorManifest.capture?.facing !== facing ||
      priorManifest.capture?.zoomDelta !== zoomDelta)
  ) {
    throw new Error(
      'Existing armor preview manifest uses a different career, character, background, facing, or schema.',
    );
  }

  const manifest = {
    schema: 'emissaryx/armor-set-render-cache/1',
    generatedAt: new Date().toISOString(),
    sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
    }).trim(),
    source: 'production API itemSet membership + Gear Preview Wartool renderer',
    capture: {
      viewport: { width: 1440, height: 1000, deviceScaleFactor: 2 },
      image: {
        width: 640,
        height: 760,
        framing: 'transparent-render-bounds centered on solid background',
        scale: 'fit within 82% height and 84% width',
      },
      background,
      border: false,
      facing,
      zoomDelta,
      animation: 'disabled after API-backed idle selection',
    },
    career,
    character,
    discoveredSetIds:
      priorManifest?.discoveredSetIds ??
      (requestedSetIds ? undefined : targetSetIds),
    sets: priorManifest?.sets ?? [],
  };
  const manifestSetsById = new Map(manifest.sets.map((set) => [set.id, set]));
  const validFingerprints = new Map(
    [...manifestSetsById.values()]
      .filter((record) =>
        isValidCachedImage(
          path.join(outputDirectory, `${record.id}.png`),
          record,
        ),
      )
      .map((record) => [record.appearanceFingerprint, record]),
  );
  const unavailable = [];
  const saveManifest = () => {
    manifest.sets = [...manifestSetsById.values()];
    manifest.generatedAt = new Date().toISOString();
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  };
  const allSetIds = targetSetIds;
  const pendingSetIds = allSetIds.filter((id) => {
    const record = manifestSetsById.get(id);
    return !isValidCachedImage(path.join(outputDirectory, `${id}.png`), record);
  });
  const setsPerBrowserRun = 4;
  for (
    let offset = 0;
    offset < pendingSetIds.length;
    offset += setsPerBrowserRun
  ) {
    const browserSetIds = pendingSetIds.slice(
      offset,
      offset + setsPerBrowserRun,
    );
    await withGearPreviewBrowser(async (browser) => {
      for (const id of browserSetIds) {
        const set = sets.get(id);
        const outputPath = path.join(outputDirectory, `${id}.png`);
        const existingRecord = manifestSetsById.get(id);
        if (isValidCachedImage(outputPath, existingRecord)) {
          if (existingRecord.status !== 'ready') {
            manifestSetsById.set(id, {
              ...existingRecord,
              status: 'ready',
            });
            saveManifest();
          }
          continue;
        }
        let fingerprint;
        try {
          fingerprint = appearanceFingerprint(character, set);
        } catch (error) {
          const captureError = String(error?.message ?? error);
          const retryable =
            /browser run exceeded|target page, context or browser has been closed|browser has been closed/i.test(
              captureError,
            );
          const record = {
            id,
            name: set?.name ?? id,
            level: set?.level ?? null,
            status: retryable ? 'retryable' : 'unavailable',
            ...(retryable
              ? { retryReason: captureError }
              : { unavailableReason: captureError }),
            career,
            characterId: character.id,
            gender: character.gender,
            race: character.race ?? null,
            items: set?.items ?? [],
            checkedAt: new Date().toISOString(),
          };
          manifestSetsById.set(id, record);
          if (!retryable) {
            unavailable.push({
              id,
              name: record.name,
              reason: record.unavailableReason,
            });
          }
          saveManifest();
          continue;
        }
        const duplicate = validFingerprints.get(fingerprint);
        if (
          duplicate &&
          isValidCachedImage(
            path.join(outputDirectory, `${duplicate.id}.png`),
            duplicate,
          )
        ) {
          fs.copyFileSync(
            path.join(outputDirectory, `${duplicate.id}.png`),
            outputPath,
          );
          manifestSetsById.set(id, {
            ...duplicate,
            id,
            name: set.name,
            level: set.level,
            image: `/armor-set-previews/${careerSlug}/${id}.png`,
            bytes: fs.statSync(outputPath).size,
            items: makeSetHash(character, set).items.map(
              ({ id: itemId, name, slot, modelId }) => ({
                id: itemId,
                name,
                slot,
                modelId,
              }),
            ),
            appearanceFingerprint: fingerprint,
            reusedFromSetId: duplicate.id,
          });
          saveManifest();
          continue;
        }
        try {
          const record = await captureSet(browser, character, set);
          manifestSetsById.set(id, { ...record, status: 'ready' });
          validFingerprints.set(record.appearanceFingerprint, {
            ...record,
            status: 'ready',
          });
        } catch (error) {
          const record = {
            id,
            name: set?.name ?? id,
            level: set?.level ?? null,
            status: 'unavailable',
            unavailableReason: String(error?.message ?? error),
            career,
            characterId: character.id,
            gender: character.gender,
            race: character.race ?? null,
            items: set?.items ?? [],
            appearanceFingerprint: fingerprint,
            checkedAt: new Date().toISOString(),
          };
          manifestSetsById.set(id, record);
          unavailable.push({
            id,
            name: record.name,
            reason: record.unavailableReason,
          });
        }
        saveManifest();
        process.stdout.write(
          `${career}: ${id} ${manifestSetsById.get(id)?.status}\n`,
        );
      }
    });
  }
  saveManifest();
  process.stdout.write(
    `${JSON.stringify({ career, character, totalSets: targetSetIds.length, ready: [...manifestSetsById.values()].filter(({ status }) => status === 'ready').length, unavailable }, null, 2)}\n`,
  );
})().catch((error) => {
  process.stderr.write(`${error.stack ?? error}\n`);
  process.exitCode = 1;
});

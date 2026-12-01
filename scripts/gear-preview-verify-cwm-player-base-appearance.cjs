const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const origin = process.env.GEAR_PREVIEW_ORIGIN ?? 'http://127.0.0.1:4192';
const output =
  process.env.GEAR_PREVIEW_CAPTURE_DIR ??
  path.join(os.tmpdir(), 'gear-preview-cwm-player-base');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
fs.mkdirSync(output, { recursive: true });

withGearPreviewBrowser(async (browser) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const errors = [];
  const failed = [];
  const localSourceResponses = [];
  const playerBodies = [];
  const slayerHairAssets = [];
  const choppaDecalResponses = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) =>
    failed.push(
      `${request.method()} ${request.url()} ${request.failure()?.errorText}`,
    ),
  );
  page.on('response', (response) => {
    if (response.url().startsWith(`${origin}/src/`))
      localSourceResponses.push({
        status: response.status(),
        url: response.url(),
      });
    const match = response
      .url()
      .match(
        /\/art\/figures\/base_body_01\/(cwm|cmm|cmf|dwm|dwf|def|orm)\.glb/i,
      );
    if (match)
      playerBodies.push({
        body: match[1].toLowerCase(),
        status: response.status(),
      });
    const hair = response
      .url()
      .match(
        /\/art\/figures\/([^/]*(?:hair|hair_sl)[^/]*)\/(dwm|dwf|orm)\.glb/i,
      );
    if (hair)
      slayerHairAssets.push({
        part: hair[1],
        body: hair[2],
        status: response.status(),
      });
    if (/orm_base_(?:bacc|hacc)_wp_02/i.test(response.url()))
      choppaDecalResponses.push({
        url: response.url(),
        status: response.status(),
      });
  });
  try {
    await page.goto(
      `${origin}/character/645193/gear-preview?gpInspectWartoolMaterials=1#gearpreview=animate=0`,
      {
        waitUntil: 'domcontentloaded',
        timeout: 45_000,
      },
    );
    const canvas = page.locator('.gear-preview__scene-viewport canvas').last();
    await canvas.waitFor({ state: 'visible', timeout: 60_000 });
    await page.waitForFunction(
      () =>
        Object.values(window.__gearPreviewWartoolMaterials ?? {}).some(
          (model) => model.modelUrl?.includes('/base_body_01/'),
        ),
      undefined,
      { timeout: 45_000 },
    );
    const activeRenderer = await page.evaluate(() => {
      const element = document.querySelector(
        '.gear-preview__scene-viewport canvas',
      );
      const key =
        element &&
        Object.keys(element).find((name) => name.startsWith('__reactFiber$'));
      let fiber = key ? element[key] : null;
      const components = [];
      for (let index = 0; fiber && index < 100; index++, fiber = fiber.return) {
        const type = fiber.elementType || fiber.type;
        const name =
          typeof type === 'function'
            ? type.displayName || type.name
            : typeof type === 'string'
              ? type
              : '';
        if (name) components.push(name);
      }
      return {
        renderer: document
          .querySelector('.gear-preview__scene-viewport [data-renderer-model]')
          ?.getAttribute('data-renderer'),
        rendererModel: document
          .querySelector('.gear-preview__scene-viewport [data-renderer-model]')
          ?.getAttribute('data-renderer-model'),
        components,
        modelUrls: Object.values(window.__gearPreviewWartoolMaterials ?? {})
          .map((model) => model.modelUrl)
          .filter(Boolean),
      };
    });
    assert.equal(activeRenderer.renderer, 'wartool');
    assert(
      activeRenderer.rendererModel,
      `Active renderer model marker is missing: ${JSON.stringify(activeRenderer)}`,
    );
    assert(
      activeRenderer.components.includes('NpcModelView'),
      `Extracted Wartool is not mounted: ${JSON.stringify(activeRenderer)}`,
    );
    assert(
      activeRenderer.modelUrls.some((url) => url.includes('/base_body_01/')),
      `No active Wartool player model marker: ${JSON.stringify(activeRenderer)}`,
    );
    assert(
      localSourceResponses.some((response) => response.status === 200),
      `Current local Vite modules were not served: ${JSON.stringify(localSourceResponses)}`,
    );
    const appearanceGroup = (name) =>
      page.locator('.gear-preview__look-group').filter({
        has: page.locator('strong', { hasText: new RegExp(`^${name}$`) }),
      });
    const selectAppearance = async (group, choice) => {
      const controls = appearanceGroup(group);
      assert(await controls.count(), `${group} control is not available`);
      await controls.getByRole('button', { name: choice, exact: true }).click();
      await page.waitForFunction(
        ({ group, choice }) => {
          const node = [
            ...document.querySelectorAll('.gear-preview__look-group'),
          ].find(
            (item) =>
              item.querySelector('strong')?.textContent?.trim() === group,
          );
          return (
            node
              ?.querySelector('button[aria-pressed="true"]')
              ?.textContent?.trim() === choice
          );
        },
        { group, choice },
        { timeout: 15_000 },
      );
      await wait(700);
    };
    const capturePair = async (name) => {
      const front = path.join(output, `${name}-front-wartool.png`);
      const rear = path.join(output, `${name}-rear-wartool.png`);
      await wait(500);
      await canvas.screenshot({ path: front });
      const bounds = await canvas.boundingBox();
      assert(bounds, 'Canvas bounds unavailable');
      const x = bounds.x + bounds.width / 2;
      const y = bounds.y + bounds.height / 2;
      const delta = bounds.height * 0.45;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + delta, y, { steps: 14 });
      await page.mouse.up();
      await wait(600);
      await canvas.screenshot({ path: rear });
      await page.mouse.move(x + delta, y);
      await page.mouse.down();
      await page.mouse.move(x, y, { steps: 14 });
      await page.mouse.up();
      await wait(400);
      return { front, rear };
    };
    const setCareer = async (career, artId, gender = 1) => {
      await page.locator('#gear-career').selectOption(career);
      if (gender === 2)
        await page.getByLabel('Female', { exact: true }).check();
      await page.waitForFunction(
        ({ career, artId, gender }) =>
          document.querySelector('#gear-career')?.value === career &&
          (artId == null ||
            document.querySelector('.gear-preview__looks-panel')?.dataset
              .artId === String(artId)) &&
          Boolean(
            document.querySelector('.gear-preview__looks-panel')?.dataset.artId,
          ) &&
          document.querySelector('.gear-preview__looks-panel')?.dataset
            .gender === String(gender),
        { career, artId, gender },
        { timeout: 60_000 },
      );
      await wait(900);
    };
    const waitForCareerCatalog = async () => {
      await page.waitForFunction(
        () => {
          const select = document.querySelector('#gear-armor-set-choice');
          return (
            select instanceof HTMLSelectElement &&
            !select.disabled &&
            [...select.options].some((option) => option.value)
          );
        },
        undefined,
        { timeout: 60_000 },
      );
      await wait(1_000);
    };
    const equipDefault = async () => {
      const selector = page.locator('#gear-armor-set-choice');
      const first = await selector
        .locator('option')
        .evaluateAll((options) => options.find((item) => item.value)?.value);
      assert(first, 'No armour set available for selected career');
      await selector.selectOption(first);
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll('.gear-preview__slot-select')].some(
            (button) =>
              button.getAttribute('aria-label')?.startsWith('Body:') &&
              !button.getAttribute('aria-label').includes(': Empty.'),
          ),
        { timeout: 60_000 },
      );
      await wait(900);
    };
    const clearEquipment = async () => {
      const alreadyEmpty = await page
        .locator('.gear-preview__slot-select')
        .evaluateAll(
          (buttons) =>
            buttons.length > 0 &&
            buttons.every((button) =>
              button.getAttribute('aria-label')?.includes(': Empty.'),
            ),
        );
      if (alreadyEmpty) return;
      await page
        .getByRole('button', { name: 'Clear equipment', exact: true })
        .click();
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll('.gear-preview__slot-select')].length >
            0 &&
          [...document.querySelectorAll('.gear-preview__slot-select')].every(
            (button) => button.getAttribute('aria-label')?.includes(': Empty.'),
          ),
        undefined,
        { timeout: 30_000 },
      );
      await wait(900);
    };
    const results = [];
    const captureTattooStates = async (
      career,
      label,
      choices,
      artId,
      gender = 1,
    ) => {
      await setCareer(
        career,
        artId ?? { MARAUDER: 44, CHOSEN: 43, ZEALOT: 18 }[career],
        gender,
      );
      if (career === 'CHOSEN') {
        assert.equal(
          await appearanceGroup('Tattoo').count(),
          0,
          'Chosen unexpectedly exposes tattoo customization',
        );
        await equipDefault();
        const armored = await capturePair('chosen-clean-armored');
        await clearEquipment();
        const unarmored = await capturePair('chosen-clean-unarmored');
        results.push({
          career,
          controls: 'no Tattoo group',
          armored,
          unarmored,
        });
        return;
      }
      for (const choice of choices) {
        assert(
          await appearanceGroup('Tattoo')
            .getByRole('button', { name: choice, exact: true })
            .count(),
          `${career} Tattoo ${choice} selector is unavailable`,
        );
      }
      await equipDefault();
      for (const choice of choices) {
        await selectAppearance('Tattoo', choice);
        results.push({
          career,
          tattoo: choice,
          armored: await capturePair(
            `${career.toLowerCase()}-${label}-${choice.replaceAll(' ', '').toLowerCase()}-armored`,
          ),
        });
      }
      await clearEquipment();
      for (const choice of choices) {
        await selectAppearance('Tattoo', choice);
        results.push({
          career,
          tattoo: choice,
          unarmored: await capturePair(
            `${career.toLowerCase()}-${label}-${choice.replaceAll(' ', '').toLowerCase()}-unarmored`,
          ),
        });
      }
    };

    const runIntegrityCycle = async ({
      career,
      label,
      artId,
      group,
      selected,
      clearChoice = null,
      gender = 1,
      hair = null,
    }) => {
      await setCareer(career, artId, gender);
      await waitForCareerCatalog();
      await clearEquipment();
      if (hair) await selectAppearance('Hair', hair);
      if (group && selected) await selectAppearance(group, selected);
      if (career === 'CHOPPA') {
        await appearanceGroup('Tattoo colour')
          .getByRole('button', { name: 'Skull White', exact: true })
          .click();
      }
      const bareBefore = await capturePair(
        `integrity-${label}-unarmored-before-wartool`,
      );
      await equipDefault();
      if (
        career === 'SLAYER' &&
        (await page.locator('#gear-helm-choice').count())
      ) {
        await page.locator('#gear-helm-choice').selectOption('0');
      }
      const armored = await capturePair(`integrity-${label}-armored-wartool`);
      await clearEquipment();
      const bareAfter = await capturePair(
        `integrity-${label}-unarmored-after-removal-wartool`,
      );
      let clearedTrait = null;
      if (group && clearChoice) {
        await selectAppearance(group, clearChoice);
        clearedTrait = await capturePair(
          `integrity-${label}-${clearChoice.replaceAll(' ', '').toLowerCase()}-after-trait-clear-wartool`,
        );
      }
      return {
        career,
        artId,
        selected: selected ?? null,
        clearChoice,
        bareBefore,
        armored,
        bareAfter,
        clearedTrait,
      };
    };

    if (process.env.GEAR_PREVIEW_CASE === 'INTEGRITY') {
      const integrity = [];
      await setCareer('KNIGHT_OF_THE_BLAZING_SUN', 174, 1);
      await waitForCareerCatalog();
      await clearEquipment();
      const knightBareBefore = await capturePair(
        'integrity-knight-6009-unarmored-before-wartool',
      );
      const knightSet = page.locator('#gear-armor-set-choice');
      await page.waitForFunction(
        () =>
          [
            ...(document.querySelector('#gear-armor-set-choice')?.options ??
              []),
          ].some((option) => option.value === '6009'),
        undefined,
        { timeout: 60_000 },
      );
      await knightSet.selectOption('6009');
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll('.gear-preview__slot-select')].some(
            (button) =>
              button
                .getAttribute('aria-label')
                ?.startsWith('Belt: Faulds of the Braggart.'),
          ),
        undefined,
        { timeout: 60_000 },
      );
      const knight6009Runtime = await page
        .waitForFunction(
          () => {
            const body = Object.values(
              window.__gearPreviewWartoolMaterials ?? {},
            ).find((model) =>
              model.modelUrl?.includes('/base_body_01/emm.glb'),
            );
            return body?.wornFigureUses?.includes('em_armor_kn_01_belt') &&
              body?.wornTextureMap?.size === 0
              ? body
              : null;
          },
          undefined,
          { timeout: 30_000 },
        )
        .then((handle) => handle.jsonValue());
      assert.equal(
        knight6009Runtime.painted,
        false,
        'The empty belt decal map must not overwrite Braggart armor maps',
      );
      const knight6009Armored = await capturePair(
        'integrity-knight-6009-armored-wartool',
      );
      await clearEquipment();
      const knight6009AfterClear = await capturePair(
        'integrity-knight-6009-unarmored-after-removal-wartool',
      );
      integrity.push({
        career: 'KNIGHT_OF_THE_BLAZING_SUN',
        artId: 174,
        setId: '6009',
        painted: knight6009Runtime.painted,
        wornTextureMapSize: knight6009Runtime.wornTextureMap.size,
        bareBefore: knightBareBefore,
        armored: knight6009Armored,
        bareAfterRemoval: knight6009AfterClear,
      });
      integrity.push(
        await runIntegrityCycle({
          career: 'ZEALOT',
          label: 'zealot-cmm-tattoo1',
          artId: 18,
          group: 'Tattoo',
          selected: 'Tattoo 1',
          clearChoice: 'None',
        }),
      );
      integrity.push(
        await runIntegrityCycle({
          career: 'MAGUS',
          label: 'magus-cmm-scar1',
          artId: 17,
          group: 'Accessory',
          selected: 'Scar 1',
          clearChoice: 'None',
        }),
      );
      integrity.push(
        await runIntegrityCycle({
          career: 'MARAUDER',
          label: 'marauder-cwm-tattoo1',
          artId: 44,
          group: 'Tattoo',
          selected: 'Tattoo 1',
          clearChoice: 'None',
        }),
      );
      integrity.push(
        await runIntegrityCycle({
          career: 'CHOSEN',
          label: 'chosen-clean-cwm',
          artId: 43,
        }),
      );
      integrity.push(
        await runIntegrityCycle({
          career: 'SLAYER',
          label: 'slayer-hair2-tattoo1',
          artId: 1128,
          group: 'Tattoo',
          selected: 'Tattoo 1',
          clearChoice: 'None',
          hair: 'Hair 2',
        }),
      );
      integrity.push(
        await runIntegrityCycle({
          career: 'CHOPPA',
          label: 'choppa-white-warpaint1',
          artId: 252,
          group: 'Tattoo',
          selected: 'Tattoo 1',
          clearChoice: 'None',
        }),
      );
      await setCareer('IRON_BREAKER', 138, 1);
      await waitForCareerCatalog();
      await clearEquipment();
      const skin = appearanceGroup('Skin colour').locator('button');
      const enabledSkin = await skin.evaluateAll((buttons) =>
        buttons
          .map((button, index) => ({
            index,
            label: button.getAttribute('aria-label'),
            disabled: button.disabled,
          }))
          .filter((entry) => !entry.disabled),
      );
      assert(
        enabledSkin.length >= 3,
        `Expected at least three male Dwarf skin swatches: ${JSON.stringify(enabledSkin)}`,
      );
      const skinEvidence = [];
      for (const entry of [
        enabledSkin[0],
        enabledSkin[Math.floor((enabledSkin.length - 1) / 2)],
        enabledSkin.at(-1),
      ]) {
        await skin.nth(entry.index).click();
        await wait(700);
        skinEvidence.push({
          swatch: entry,
          captures: await capturePair(
            `integrity-dwarf-male-skin-${entry.index}-wartool`,
          ),
        });
      }
      await skin.nth(enabledSkin[0].index).click();
      const dwarfBareBefore = await capturePair(
        'integrity-dwarf-male-unarmored-before-wartool',
      );
      await equipDefault();
      const dwarfArmored = await capturePair(
        'integrity-dwarf-male-armored-wartool',
      );
      await clearEquipment();
      const dwarfBareAfter = await capturePair(
        'integrity-dwarf-male-unarmored-after-removal-wartool',
      );
      integrity.push({
        career: 'IRON_BREAKER',
        artId: 138,
        skinSwatches: enabledSkin,
        bareBefore: dwarfBareBefore,
        armored: dwarfArmored,
        bareAfterRemoval: dwarfBareAfter,
      });
      results.push({ integrity, skinEvidence });
    } else if (process.env.GEAR_PREVIEW_CASE === 'INTEGRITY_REMAINDER') {
      const integrity = [];
      integrity.push(
        await runIntegrityCycle({
          career: 'MARAUDER',
          label: 'marauder-cwm-tattoo1',
          artId: 44,
          group: 'Tattoo',
          selected: 'Tattoo 1',
          clearChoice: 'None',
        }),
      );
      integrity.push(
        await runIntegrityCycle({
          career: 'CHOSEN',
          label: 'chosen-clean-cwm',
          artId: 43,
        }),
      );
      integrity.push(
        await runIntegrityCycle({
          career: 'SLAYER',
          label: 'slayer-hair2-tattoo1',
          artId: 1128,
          group: 'Tattoo',
          selected: 'Tattoo 1',
          clearChoice: 'None',
          hair: 'Hair 2',
        }),
      );
      integrity.push(
        await runIntegrityCycle({
          career: 'CHOPPA',
          label: 'choppa-white-warpaint1',
          artId: 252,
          group: 'Tattoo',
          selected: 'Tattoo 1',
          clearChoice: 'None',
        }),
      );
      await setCareer('MAGUS', 17);
      await waitForCareerCatalog();
      await clearEquipment();
      await selectAppearance('Accessory', 'None');
      const magusScarCleared = await capturePair(
        'integrity-magus-cmm-none-after-scar-clear-wartool',
      );
      await setCareer('IRON_BREAKER', 138, 1);
      await waitForCareerCatalog();
      await clearEquipment();
      const skin = appearanceGroup('Skin colour').locator('button');
      const enabledSkin = await skin.evaluateAll((buttons) =>
        buttons
          .map((button, index) => ({
            index,
            label: button.getAttribute('aria-label'),
            disabled: button.disabled,
          }))
          .filter((entry) => !entry.disabled),
      );
      assert(
        enabledSkin.length >= 3,
        `Expected at least three male Dwarf skin swatches: ${JSON.stringify(enabledSkin)}`,
      );
      const skinEvidence = [];
      for (const entry of [
        enabledSkin[0],
        enabledSkin[Math.floor((enabledSkin.length - 1) / 2)],
        enabledSkin.at(-1),
      ]) {
        await skin.nth(entry.index).click();
        await wait(700);
        skinEvidence.push({
          swatch: entry,
          captures: await capturePair(
            `integrity-dwarf-male-skin-${entry.index}-wartool`,
          ),
        });
      }
      await skin.nth(enabledSkin[0].index).click();
      const dwarfBareBefore = await capturePair(
        'integrity-dwarf-male-unarmored-before-wartool',
      );
      await equipDefault();
      const dwarfArmored = await capturePair(
        'integrity-dwarf-male-armored-wartool',
      );
      await clearEquipment();
      const dwarfBareAfter = await capturePair(
        'integrity-dwarf-male-unarmored-after-removal-wartool',
      );
      integrity.push({
        career: 'IRON_BREAKER',
        artId: 138,
        skinSwatches: enabledSkin,
        bareBefore: dwarfBareBefore,
        armored: dwarfArmored,
        bareAfterRemoval: dwarfBareAfter,
      });
      results.push({ integrity, skinEvidence, magusScarCleared });
    } else if (process.env.GEAR_PREVIEW_CASE === 'SLAYER') {
      await captureTattooStates('SLAYER', 'dwarf', [
        'None',
        'Tattoo 1',
        'Tattoo 13',
        'None',
      ]);
    } else if (process.env.GEAR_PREVIEW_CASE === 'SLAYER_HAIR') {
      await setCareer('SLAYER', 1128);
      await clearEquipment();
      await selectAppearance('Tattoo', 'None');
      await selectAppearance('Hair', 'Hair 2');
      const mohawkNone = await capturePair(
        'slayer-hair2-mohawk-tattoo-none-unarmored',
      );
      await selectAppearance('Tattoo', 'Tattoo 1');
      const mohawkTattoo1 = await capturePair(
        'slayer-hair2-mohawk-tattoo1-unarmored',
      );
      await selectAppearance('Tattoo', 'Tattoo 13');
      const mohawkTattoo13 = await capturePair(
        'slayer-hair2-mohawk-tattoo13-unarmored',
      );
      await selectAppearance('Tattoo', 'None');
      const mohawkClearAfterSwitch = await capturePair(
        'slayer-hair2-mohawk-tattoo-cleared-after-switch',
      );
      const hairControl = appearanceGroup('Hair');
      const styles = await hairControl.locator('button').allTextContents();
      const styleSelections = [];
      for (const style of styles) {
        await selectAppearance('Hair', style.trim());
        const file = path.join(
          output,
          `slayer-hair-${style
            .trim()
            .replaceAll(/[^a-z0-9]+/gi, '-')
            .toLowerCase()}-front-wartool.png`,
        );
        await wait(350);
        await canvas.screenshot({ path: file });
        styleSelections.push({
          style: style.trim(),
          selected: await hairControl
            .getByRole('button', { name: style.trim(), exact: true })
            .getAttribute('aria-pressed'),
          screenshot: file,
        });
      }
      await selectAppearance('Hair', 'Hair 2');
      const hairColors = await appearanceGroup('Hair colour')
        .locator('button')
        .evaluateAll((buttons) =>
          buttons
            .map((button) => button.getAttribute('aria-label'))
            .filter(Boolean),
        );
      let hairColorCaptures = [];
      if (hairColors.length > 1) {
        for (const color of [hairColors[0], hairColors.at(-1)]) {
          await appearanceGroup('Hair colour')
            .getByRole('button', { name: color, exact: true })
            .click();
          await wait(500);
          const file = path.join(
            output,
            `slayer-hair2-mohawk-hair-color-${color.replaceAll(/[^a-z0-9]+/gi, '-').toLowerCase()}-front-wartool.png`,
          );
          await canvas.screenshot({ path: file });
          hairColorCaptures.push({ color, screenshot: file });
        }
      }
      await selectAppearance('Tattoo', 'Tattoo 1');
      const tattooColors = await appearanceGroup('Tattoo colour')
        .locator('button')
        .evaluateAll((buttons) =>
          buttons
            .map((button) => button.getAttribute('aria-label'))
            .filter(Boolean),
        );
      let tattooColorCaptures = [];
      if (tattooColors.length > 1) {
        for (const color of [tattooColors[0], tattooColors.at(-1)]) {
          await appearanceGroup('Tattoo colour')
            .getByRole('button', { name: color, exact: true })
            .click();
          await wait(500);
          const file = path.join(
            output,
            `slayer-hair2-mohawk-tattoo-color-${color.replaceAll(/[^a-z0-9]+/gi, '-').toLowerCase()}-front-wartool.png`,
          );
          await canvas.screenshot({ path: file });
          tattooColorCaptures.push({ color, screenshot: file });
        }
      }
      const armorSet = page.locator('#gear-armor-set-choice');
      const setId = await armorSet
        .locator('option')
        .evaluateAll(
          (options) => options.find((option) => option.value)?.value,
        );
      assert(setId, 'No Slayer armor set is available');
      await armorSet.selectOption(setId);
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll('.gear-preview__slot-select')].some(
            (button) =>
              button.getAttribute('aria-label')?.startsWith('Body:') &&
              !button.getAttribute('aria-label').includes(': Empty.'),
          ),
        { timeout: 60_000 },
      );
      await page.locator('#gear-helm-choice').selectOption('0');
      await selectAppearance('Hair', 'Hair 2');
      await selectAppearance('Tattoo', 'Tattoo 1');
      const armoredNoHelm = await capturePair(
        'slayer-hair2-mohawk-tattoo1-armored-no-helm',
      );
      const helm = page.locator('#gear-helm-choice');
      const helmOptions = await helm.locator('option').evaluateAll((options) =>
        options
          .filter(
            (option) => option.value !== '__base__' && option.value !== '0',
          )
          .map((option) => ({
            value: option.value,
            label: option.textContent?.trim(),
          })),
      );
      let helmetViews = null;
      if (helmOptions.length) {
        await helm.selectOption(helmOptions[0].value);
        await wait(1_000);
        helmetViews = await capturePair(
          'slayer-hair2-mohawk-tattoo1-helmet-equipped',
        );
        await helm.selectOption('0');
        await wait(1_000);
        helmetViews = {
          equipped: helmetViews,
          removed: await capturePair(
            'slayer-hair2-mohawk-tattoo1-helmet-removed',
          ),
        };
      }
      results.push({
        career: 'SLAYER',
        art: 1128,
        body: 'dwm',
        hairStyleCount: styles.length,
        styleSelections,
        mohawkNone,
        mohawkTattoo1,
        mohawkTattoo13,
        mohawkClearAfterSwitch,
        hairColorCaptures,
        tattooColorCaptures,
        armoredNoHelm,
        helmetOptions: helmOptions.slice(0, 1),
        helmetViews,
      });
    } else if (process.env.GEAR_PREVIEW_CASE === 'WITCH_ELF') {
      await captureTattooStates(
        'WITCH_ELF',
        'dark-elf',
        ['None', 'Tattoo 1'],
        118,
        2,
      );
    } else if (process.env.GEAR_PREVIEW_CASE === 'FEMALE_ZEALOT') {
      await captureTattooStates(
        'ZEALOT',
        'cmm-female',
        ['None', 'Tattoo 1'],
        16,
        2,
      );
    } else if (process.env.GEAR_PREVIEW_CASE === 'CHOPPA') {
      await setCareer('CHOPPA', 252, 1);
      const tattooColors = appearanceGroup('Tattoo colour');
      assert(
        await tattooColors
          .getByRole('button', { name: 'Skull White', exact: true })
          .count(),
        'Source-backed Choppa Tattoo colour Skull White is unavailable',
      );
      await equipDefault();
      await selectAppearance('Tattoo', 'Tattoo 1');
      await tattooColors
        .getByRole('button', { name: 'Skull White', exact: true })
        .click();
      await wait(700);
      const whiteSwatchPressed = await tattooColors
        .getByRole('button', { name: 'Skull White', exact: true })
        .getAttribute('aria-pressed');
      assert.equal(
        whiteSwatchPressed,
        'true',
        'Choppa Tattoo colour Skull White did not become selected',
      );
      const armoredTattoo1 = await capturePair(
        'choppa-greenskin-warpaint-tattoo1-skull-white-armored',
      );
      await selectAppearance('Tattoo', 'None');
      const armoredNone = await capturePair(
        'choppa-greenskin-warpaint-none-skull-white-armored',
      );
      await clearEquipment();
      await selectAppearance('Tattoo', 'Tattoo 1');
      const unarmoredTattoo1 = await capturePair(
        'choppa-greenskin-warpaint-tattoo1-skull-white-unarmored',
      );
      await selectAppearance('Tattoo', 'None');
      const unarmoredNone = await capturePair(
        'choppa-greenskin-warpaint-none-skull-white-unarmored',
      );
      await selectAppearance('Tattoo', 'Tattoo 1');
      await tattooColors
        .getByRole('button', { name: 'Skull White', exact: true })
        .click();
      await page.waitForFunction(
        () => {
          const models = window.__gearPreviewWartoolMaterials;
          const body = Object.values(models ?? {}).find((inspection) =>
            inspection.modelUrl?.includes('/base_body_01/orm.glb'),
          );
          return body?.figureUses?.includes(5917) && body?.figureTextureAtlases;
        },
        undefined,
        { timeout: 20_000 },
      );
      const tattoo1Pressed = await appearanceGroup('Tattoo')
        .getByRole('button', { name: 'Tattoo 1', exact: true })
        .getAttribute('aria-pressed');
      assert.equal(
        tattoo1Pressed,
        'true',
        'Choppa Tattoo 1 was not selected for composition inspection',
      );
      const tattoo1Textures = await page
        .waitForFunction(
          () => {
            const models = window.__gearPreviewWartoolMaterials;
            const body = Object.values(models ?? {}).find((inspection) =>
              inspection.modelUrl?.includes('/base_body_01/orm.glb'),
            );
            return body?.figureTextureAtlases ? body : null;
          },
          undefined,
          { timeout: 20_000 },
        )
        .then((handle) => handle.jsonValue())
        .then((body) => ({
          ...body,
          figureTextureAtlases: body.figureTextureAtlases.map(
            ({ diffuseDataUrl, ...atlas }) => atlas,
          ),
        }));
      results.push({
        career: 'CHOPPA',
        tattoo1Pressed,
        tattooColor: 'Skull White',
        whiteSwatchPressed,
        armoredTattoo1,
        armoredNone,
        unarmoredTattoo1,
        unarmoredNone,
        tattoo1Textures,
      });
    } else if (process.env.GEAR_PREVIEW_CASE === 'OTHER_DWARVES') {
      const dwarves = [
        {
          career: 'IRON_BREAKER',
          genders: [
            { gender: 1, art: 138 },
            { gender: 2, art: 134 },
          ],
        },
        {
          career: 'ENGINEER',
          genders: [
            { gender: 1, art: 136 },
            { gender: 2, art: 132 },
          ],
        },
        {
          career: 'RUNE_PRIEST',
          genders: [
            { gender: 1, art: 139 },
            { gender: 2, art: 135 },
          ],
        },
      ];
      for (const entry of dwarves)
        for (const { gender, art } of entry.genders) {
          await setCareer(entry.career, art, gender);
          assert.equal(
            await appearanceGroup('Tattoo').count(),
            0,
            `${entry.career}/${gender} unexpectedly exposes a Tattoo group`,
          );
          await clearEquipment();
          const hairGroup = appearanceGroup('Hair');
          const hairChoice = (
            await hairGroup.locator('button').allTextContents()
          ).find((name) => /^Hair 1$/.test(name.trim()));
          assert(
            hairChoice,
            `${entry.career}/${gender} has no source Hair 1 choice`,
          );
          await selectAppearance('Hair', hairChoice.trim());
          const bare = await capturePair(
            `${entry.career.toLowerCase()}-g${gender}-hair1-unarmored`,
          );
          await equipDefault();
          if (await page.locator('#gear-helm-choice').count())
            await page.locator('#gear-helm-choice').selectOption('0');
          const armored = await capturePair(
            `${entry.career.toLowerCase()}-g${gender}-hair1-armored-no-helm`,
          );
          results.push({
            career: entry.career,
            gender,
            art,
            hairChoice: hairChoice.trim(),
            tattoos: 'no CharacterArt Tattoo group',
            bare,
            armored,
          });
        }
    } else {
      await captureTattooStates('CHOSEN', 'control', []);
      await captureTattooStates('MARAUDER', 'cwm', [
        'None',
        'Tattoo 1',
        'Tattoo 13',
        'None',
      ]);
      await captureTattooStates('ZEALOT', 'cmm', ['None', 'Tattoo 1']);
      await captureTattooStates('SLAYER', 'dwarf', [
        'None',
        'Tattoo 1',
        'Tattoo 13',
      ]);
      await setCareer('MAGUS', 17);
      await equipDefault();
      await selectAppearance('Accessory', 'Scar 1');
      const magusArmored = await capturePair('magus-cmm-scar1-armored');
      await selectAppearance('Accessory', 'None');
      const magusArmoredNone = await capturePair('magus-cmm-scar-none-armored');
      await clearEquipment();
      await selectAppearance('Accessory', 'Scar 1');
      const magusBare = await capturePair('magus-cmm-scar1-unarmored');
      await selectAppearance('Accessory', 'None');
      const magusBareNone = await capturePair('magus-cmm-scar-none-unarmored');
      results.push({
        career: 'MAGUS',
        accessory: 'Scar 1 / None',
        armored: [magusArmored, magusArmoredNone],
        unarmored: [magusBare, magusBareNone],
      });
    }

    const expectedBodies = {
      SLAYER: ['dwm'],
      SLAYER_HAIR: ['dwm'],
      WITCH_ELF: ['def'],
      FEMALE_ZEALOT: ['cmf'],
      CHOPPA: ['orm'],
      OTHER_DWARVES: [],
      INTEGRITY: ['emm', 'cmm', 'cwm', 'dwm', 'orm'],
      INTEGRITY_REMAINDER: ['cmm', 'cwm', 'dwm', 'orm'],
    }[process.env.GEAR_PREVIEW_CASE];
    if (expectedBodies)
      for (const expectedBody of expectedBodies)
        assert(
          playerBodies.some(
            (entry) => entry.body === expectedBody && entry.status === 200,
          ),
          `Clean ${expectedBody.toUpperCase()} player body did not load: ${JSON.stringify(playerBodies)}`,
        );
    else {
      assert(
        playerBodies.some(
          (entry) => entry.body === 'cwm' && entry.status === 200,
        ),
        `Clean CWM player body did not load: ${JSON.stringify(playerBodies)}`,
      );
      assert(
        playerBodies.some(
          (entry) => entry.body === 'cmm' && entry.status === 200,
        ),
        `CMM player body did not load: ${JSON.stringify(playerBodies)}`,
      );
    }
    const expectedSlayerHairError = 'dw_base_hair_sl_c_01/dwm.glb';
    const unexpectedErrors = errors.filter(
      (error) => !error.includes(expectedSlayerHairError),
    );
    assert.equal(
      unexpectedErrors.length,
      0,
      `Unexpected browser exceptions: ${JSON.stringify(unexpectedErrors)}`,
    );
    assert.equal(
      failed.length,
      0,
      `Failed requests: ${JSON.stringify(failed)}`,
    );
    console.log(
      JSON.stringify(
        {
          renderer: 'extracted Wartool',
          activeRenderer,
          cacheDisabled: true,
          worktree: process.cwd(),
          localSourceResponses,
          captureDirectory: output,
          playerBodies,
          slayerHairAssets,
          choppaDecalResponses,
          results,
          expectedOptionalErrors: errors.filter((error) =>
            error.includes(expectedSlayerHairError),
          ),
          failedRequests: failed,
        },
        null,
        2,
      ),
    );
  } finally {
    await context.close();
  }
}).catch((error) => {
  console.error(error.stack ?? error);
  process.exitCode = 1;
});

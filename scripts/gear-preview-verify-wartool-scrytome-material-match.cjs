const assert = require('node:assert/strict');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const origin = process.env.GEAR_PREVIEW_ORIGIN ?? 'http://127.0.0.1:4192';
const output =
  process.env.GEAR_PREVIEW_CAPTURE_DIR ?? 'C:/Users/Trevor/AppData/Local/Temp';

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const modelResponses = [];
  const failedRequests = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) =>
    failedRequests.push(
      `${request.url()} :: ${request.failure()?.errorText ?? 'failed'}`,
    ),
  );
  page.on('response', (response) => {
    if (
      /assets\.warol\.net\/live\/(?:art\/figures|npcs)\/.*\.glb/i.test(
        response.url(),
      )
    )
      modelResponses.push({ status: response.status(), url: response.url() });
  });
  try {
    await page.goto(
      `${origin}/character/645193/gear-preview#gearpreview=animate=0`,
      { waitUntil: 'domcontentloaded', timeout: 45_000 },
    );
    const canvas = page.locator('.gear-preview__scene-viewport canvas');
    await canvas.waitFor({ state: 'visible', timeout: 60_000 });
    const career = page.locator('#gear-career');
    const initialCareerName =
      (await career.locator('option:checked').textContent())?.trim() ?? '';
    await page.waitForFunction(
      (name) =>
        new RegExp(
          `${name}: armour catalogue (?:loaded|failed to load)|${name}: no armour sets`,
        ).test(document.body.innerText),
      initialCareerName,
      { timeout: 45_000 },
    );
    if (initialCareerName !== 'Knight of the Blazing Sun') {
      await career.selectOption({ label: 'Knight of the Blazing Sun' });
      await page.waitForFunction(
        () =>
          /Knight of the Blazing Sun: armour catalogue (?:loaded|failed to load)|Knight of the Blazing Sun: no armour sets/.test(
            document.body.innerText,
          ),
        null,
        { timeout: 45_000 },
      );
    }
    await page
      .getByRole('button', { name: 'Clear equipment', exact: true })
      .click();
    const armor = page.locator('#gear-armor-set-choice');
    const cityWatch = await armor
      .locator('option')
      .evaluateAll(
        (options) =>
          options.find((option) =>
            /^City-Watch(?:\s|$)/i.test(option.textContent?.trim() ?? ''),
          )?.value ?? '',
      );
    assert.ok(
      cityWatch,
      'matched local City-Watch equipment preset must be present',
    );
    await armor.selectOption(cityWatch);

    const choose = async (groupName, optionName) => {
      const group = page.locator('.gear-preview__look-group').filter({
        has: page.locator('strong', {
          hasText: new RegExp(`^${groupName}$`),
        }),
      });
      const button = group.getByRole('button', {
        name: optionName,
        exact: true,
      });
      assert.ok(
        await button.count(),
        `missing ${groupName} option ${optionName}`,
      );
      await button.click();
    };
    await choose('Face', 'Face 13');
    await choose('Hair', 'None');
    await choose('Beard', 'Beard 6');
    await choose('Scar', 'None');
    await choose('Hair colour', 'Ochre Blonde');
    await choose('Skin colour', 'Tan');
    await choose('Eye colour', 'Blue');
    await page.waitForTimeout(2400);

    const hash = await page.evaluate(() => window.location.hash);
    assert.equal(await career.inputValue(), 'KNIGHT_OF_THE_BLAZING_SUN');
    const front = `${output}/gear-preview-parity-65-wartool-front.png`;
    await page.screenshot({ path: front, fullPage: true });
    const bounds = await canvas.boundingBox();
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + bounds.height / 2, y, { steps: 24 });
    await page.mouse.up();
    await page.waitForTimeout(1400);
    const rear = `${output}/gear-preview-parity-65-wartool-rear.png`;
    await page.screenshot({ path: rear, fullPage: true });
    const equipment = await page
      .locator(
        '#gear-helm-choice, #gear-shoulder-choice, #gear-body-choice, #gear-gloves-choice, #gear-boots-choice',
      )
      .evaluateAll((elements) =>
        elements.map((element) => ({
          id: element.id,
          value: element.value,
          label: element.selectedOptions[0]?.textContent?.trim() ?? '',
        })),
      );
    const requiredModels = [
      'armor_hvy_02_b_body',
      'helm_hvy_02_b',
      'armor_hvy_02_b_shoulder',
      'armor_hvy_02_b_gloves',
      'armor_hvy_02_b_boots',
    ];
    for (const part of requiredModels)
      assert.ok(
        modelResponses.some(
          (entry) => entry.status === 200 && entry.url.includes(`/${part}/`),
        ),
        `matched City-Watch FigurePart ${part} did not load`,
      );
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(failedRequests, []);
    console.log(
      JSON.stringify(
        {
          renderer: 'extracted Wartool',
          match: {
            career: 'Knight of the Blazing Sun',
            appearance:
              'Art174 Face13 HairNone Beard6 Hair/Skin/Eye palettes 4/4/3',
            equipment: 'City-Watch ScryTome preset 5382/5406/5430/5454/5478',
            pose: 'ready',
            camera: 'default front and opposite rear',
          },
          gearPreviewHash: hash,
          equipment,
          captures: { front, rear },
          modelResponses,
          pageErrors,
          failedRequests,
        },
        null,
        2,
      ),
    );
  } finally {
    await page.context().close();
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

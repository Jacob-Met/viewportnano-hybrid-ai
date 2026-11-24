import assert from 'node:assert/strict';

const target = 'lab.v1/specimen/3';
export const authoredSpecimen = { id: target, roughness: 0, metalness: 0.62 };

export function specimenFactors(model) {
  const factors = {};
  for (const node of model.nodes) {
    const id = node.extras?.viewportnanoMaterialId;
    if (!id) continue;
    assert.ok(!(id in factors), 'Specimen IDs must uniquely identify authored nodes');
    const { material } = model.meshes[node.mesh].primitives[0];
    const pbr = model.materials[material].pbrMetallicRoughness;
    factors[id] = { roughness: pbr.roughnessFactor, metalness: pbr.metallicFactor };
  }
  assert.equal(Object.keys(factors).length, 5);
  return factors;
}

async function labModel(page) {
  return page.evaluate(async () => {
    const bytes = await (await window.__VIEWPORTNANO__.exportBlob('glb')).arrayBuffer();
    return JSON.parse(
      new TextDecoder().decode(new Uint8Array(bytes, 20, new DataView(bytes).getUint32(12, true)))
    );
  });
}

async function pickSpecimen(page, touch = false) {
  const model = await labModel(page);
  const world = model.nodes.find((node) => node.extras?.viewportnanoMaterialId === target).matrix;
  const camera = model.nodes.find((node) => node.camera !== undefined);
  const view = camera.matrix;
  const delta = [0, 1, 2].map((i) => world[12 + i] - view[12 + i]);
  const axis = (offset) => delta.reduce((sum, value, i) => sum + value * view[offset + i], 0);
  const { yfov, aspectRatio } = model.cameras[camera.camera].perspective;
  const depth = -axis(8) * Math.tan(yfov / 2);
  const stage = page.locator('canvas.stage'),
    bounds = await stage.boundingBox();
  const position = {
    x: (bounds.width * (1 + axis(0) / (depth * aspectRatio))) / 2,
    y: (bounds.height * (1 - axis(4) / depth)) / 2,
  };
  if (touch) await stage.tap({ position });
  else await stage.click({ position });
  return model;
}

export async function verifySpecimenEditor(page, picture) {
  const state = () => page.evaluate(() => window.__VIEWPORTNANO__.getState());
  const original = await state();
  const defaults = specimenFactors(await pickSpecimen(page));
  const scope = page.locator('.material-scope');
  const rough = page.getByRole('slider', { name: 'Roughness' });
  const metal = page.getByRole('slider', { name: 'Metalness' });
  assert.equal(await scope.locator('strong').textContent(), 'BRDF sample 3');
  assert.equal(await rough.getAttribute('aria-valuenow'), '0.23');
  assert.equal(await metal.getAttribute('aria-valuenow'), '0.95');
  assert.match(
    await page.getByRole('textbox', { name: 'Scene prompt' }).getAttribute('placeholder'),
    /make this rougher/
  );
  await rough.press('Home');
  assert.equal((await state()).materialOverrides[0].roughness, 0);
  await rough.dblclick();
  assert.equal((await state()).materialOverrides, undefined);
  assert.equal(await rough.getAttribute('aria-valuenow'), '0.23');
  await page.getByRole('button', { name: 'Undo edit' }).click();
  assert.equal(await rough.getAttribute('aria-valuenow'), '0');
  await page.getByRole('button', { name: 'Redo edit' }).click();
  assert.equal(await rough.getAttribute('aria-valuenow'), '0.23');
  await rough.press('Home');
  const box = await metal.boundingBox(),
    x = box.x + box.width * 0.8,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - box.width * 0.33, y, { steps: 4 });
  await page.mouse.up();
  assert.deepEqual((await state()).materialOverrides, [authoredSpecimen]);
  assert.deepEqual((await state()).params, original.params);
  const changed = specimenFactors(await labModel(page));
  for (const id of Object.keys(defaults)) {
    if (id === target) {
      assert.ok(Math.abs(changed[id].metalness - 0.62) < 0.000001);
      assert.ok(Math.abs(changed[id].roughness) < 0.000001);
    } else assert.deepEqual(changed[id], defaults[id]);
  }
  await page.locator('.message').waitFor({ state: 'hidden' });
  await picture(page, 'selected-material-1920x1080.png');
  await page.keyboard.press('Escape');
  await page.getByRole('textbox', { name: 'Scene prompt' }).fill('make this rougher');
  await page.getByRole('button', { name: 'Apply scene prompt' }).click();
  await page.waitForFunction(
    () => window.__VIEWPORTNANO__.getState().materialOverrides?.[0]?.roughness > 0
  );
  assert.deepEqual((await state()).params, original.params);
  assert.equal(
    await page.locator('.panel').isVisible(),
    false,
    'Updating the selected specimen reopened a dismissed inspector'
  );
  await page.getByRole('button', { name: 'Undo edit' }).click();
  assert.deepEqual((await state()).materialOverrides, [authoredSpecimen]);
  await page.locator('[data-act="compare"]').click();
  const divider = page.getByRole('slider', { name: 'Before and after split' });
  for (let i = 0; i < 5; i++) await divider.press('ArrowRight');
  await pickSpecimen(page);
  assert.match(await page.locator('.selection').textContent(), /BRDF sample 3/);
  assert.equal(
    await scope.evaluate((el) => el.hidden),
    true,
    'Before pane entered the editable material scope'
  );
  for (let i = 0; i < 5; i++) await divider.press('ArrowLeft');
  await page.locator('[data-act="compare"]').click();
  await pickSpecimen(page);
  await page.getByRole('button', { name: 'Scene controls' }).click();
  assert.equal(await rough.getAttribute('aria-valuenow'), String(original.params.roughness));
  assert.equal(await metal.getAttribute('aria-valuenow'), String(original.params.metalness));
  await page.keyboard.press('Escape');
  return {
    target,
    defaults: defaults[target],
    authored: changed[target],
    fourOtherSpecimensUnchanged: true,
    globalParametersUnchanged: true,
    resetUndoRedo: true,
    beforeReadOnly: true,
    deicticPromptEditedSpecimen: true,
  };
}

export async function captureMobileSpecimen(page, picture) {
  await page.keyboard.press('Escape');
  await page.locator('[data-scene="lab"]').tap();
  await pickSpecimen(page, true);
  const scope = page.locator('.material-scope');
  assert.equal(await scope.isVisible(), true);
  assert.equal(await scope.locator('strong').textContent(), 'BRDF sample 3');
  assert.equal(await page.locator('html').evaluate((el) => el.scrollWidth > innerWidth), false);
  await page.locator('.message').waitFor({ state: 'hidden' });
  await picture(page, 'selected-material-390x844.png');
}

import { describe, expect, test } from 'bun:test';
import { DEFAULT_PARAMS, type SceneState } from '../src/contracts';
import { compileLocal, parsePatch, validatePatch } from '../src/ai/patch';
import { createAIRouter } from '../src/ai';
import { generatePatch } from '../src/ai/model';

const state = (): SceneState => ({ scene: 'torii', params: { ...DEFAULT_PARAMS }, shader: null });

describe('Scene patch validation', () => {
  test('unwraps a fenced model response and checks its payload', () => {
    const patch = { summary: 'Surface edit', params: { wetness: 0.8 } };
    const fence = String.fromCharCode(96).repeat(3);
    expect(parsePatch(fence + 'json\n' + JSON.stringify(patch) + '\n' + fence)).toEqual(patch);
  });
  test('rejects invalid values before they reach the renderer', () => {
    for (const fields of [
      { params: { roughness: NaN } },
      { params: { exposure: -1 } },
      { params: { unknown: 1 } },
      { scene: 'missing' },
      { structures: new Array(97).fill(null) },
      {
        structures: [
          {
            shape: 'sphere',
            position: [0, 0, 0],
            rotation: [0, 0, Infinity],
            scale: [1, 1, 1],
            color: [1, 0, 0],
          },
        ],
      },
      { shader: 'x'.repeat(8193) },
      { shader: 'abc\0def' },
      { unknown: true },
    ]) {
      expect(() => validatePatch({ summary: 'Invalid edit', ...fields })).toThrow();
    }
  });
});

describe('Local authoring', () => {
  test('applies bounded changes without mutating the original revision', () => {
    const original = state();
    const patch = compileLocal('warmer light and wetter stone', original);
    expect(patch.params!.lightWarmth).toBeGreaterThan(DEFAULT_PARAMS.lightWarmth);
    expect(patch.params!.roughness).toBeLessThan(DEFAULT_PARAMS.roughness);
    expect(original).toEqual(state());
    expect(compileLocal('roughness 12', original).params!.roughness).toBe(1);
  });
  test('repairs a recognized typo in the submitted shader', () => {
    const original = {
      ...state(),
      shader:
        'vce3 shadeMaterial(vce3 color, vec3 normal, vec3 world, float time) { retun color; }',
    };
    expect(compileLocal('fix shader typo', original).shader).toBe(
      'vec3 shadeMaterial(vec3 color, vec3 normal, vec3 world, float time) { return color; }'
    );
  });
  test('authors named materials, counted meshes and structural replacements', () => {
    const rings = compileLocal('add three bronze rings', state()).structures!;
    expect(rings).toHaveLength(3);
    expect(rings.every((p) => p.shape === 'torus' && p.color[0] > p.color[2])).toBe(true);
    const mech = compileLocal('rebuild an articulated arch mech', {
      ...state(),
      structures: rings,
    }).structures!;
    expect(mech).toHaveLength(17);
    expect(new Set(mech.map((p) => p.shape)).size).toBe(4);
    const lava = compileLocal('create a procedural lava shader', state());
    expect(lava.shader).toContain('vec3 shadeMaterial(');
    expect(validatePatch(lava)).toEqual(lava);
  });
  test('repairs malformed model JSON once and accounts for both model requests', async () => {
    const requests: string[] = [];
    const result = await generatePatch('wet stone', new AbortController().signal, async (input) => {
      requests.push(input);
      return {
        backend: 'browser',
        inputTokens: 10,
        outputTokens: 3,
        text:
          requests.length === 1
            ? 'invalid'
            : JSON.stringify({ summary: 'Wet stone', params: { wetness: 1 } }),
      };
    });
    expect(requests).toHaveLength(2);
    expect(requests[1]).toContain('invalid');
    expect(result.patch.params?.wetness).toBe(1);
    expect(result.output.inputTokens).toBe(20);
    expect(result.output.outputTokens).toBe(6);
  });
  test('refuses cloud-only routing offline and identifies the actual local route', async () => {
    const router = createAIRouter();
    try {
      router.setOffline(true);
      await expect(router.run('warmer light', state(), 'only_in_cloud')).rejects.toThrow();
      const result = await router.run('warmer light', state(), 'only_on_device');
      expect(result.telemetry.backend).toBe('local');
      expect(result.telemetry.offline).toBe(true);
      expect(result.telemetry.costUSD).toBe(0);
      expect(result.telemetry.inputTokens).toBeNull();
    } finally {
      router.dispose();
    }
  });
});

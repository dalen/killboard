import { describe, expect, it } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  type MiscHeldMotionRow,
  clipHeldMotionOrders,
} from '../gearPreviewHeldMotion';
import { motionClipMetadataFromGlb } from './motionClipMetadata';

const makeGlb = (extras: Record<string, unknown>) => {
  const json = JSON.stringify({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [],
    animations: [
      { name: 'weapon_holster', channels: [], samplers: [], extras },
    ],
  });
  const jsonLength = Math.ceil(json.length / 4) * 4;
  const jsonChunk = new TextEncoder().encode(json.padEnd(jsonLength, ' '));
  const buffer = new ArrayBuffer(20 + jsonChunk.length);
  const view = new DataView(buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, buffer.byteLength, true);
  view.setUint32(12, jsonChunk.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(buffer, 20).set(jsonChunk);
  return buffer;
};

describe('WarLib GLB animation metadata handoff', () => {
  it('preserves GLB animation extras through GLTFLoader and the held-event runtime', async () => {
    const originalEvents = [
      {
        start: 0.45833334,
        end: 0.45833334,
        type: 'combat',
        parameter: 'holster_main',
      },
      { start: 0.6, end: 0.6, type: 'combat', parameter: 'holster_off' },
      { start: 0.7, end: 0.7, type: 'combat', parameter: 'draw_off' },
    ];
    const originalDuration = 1.0416666;
    const glb = makeGlb({
      war_duration: originalDuration,
      war_events: originalEvents,
    });
    const metadata = motionClipMetadataFromGlb(glb);
    const loaded = await new GLTFLoader().parseAsync(glb, '');

    expect(metadata.war_events).toEqual(originalEvents);
    expect(metadata.war_duration).toBe(originalDuration);
    expect(loaded.animations[0].userData.war_events).toEqual(originalEvents);
    expect(loaded.animations[0].userData.war_duration).toBe(originalDuration);

    const rows: MiscHeldMotionRow[] = [
      { action: 'holster_main', type: 3, target: 1 },
      { action: 'holster_off', type: 3, target: 2 },
      { action: 'draw_off', type: 4, target: 2 },
    ];
    expect(clipHeldMotionOrders({ duration: 1.04 }, rows, metadata)).toEqual([
      { time: 0.45833334, type: 3, target: 1 },
      { time: 0.6, type: 3, target: 2 },
      { time: 0.7, type: 4, target: 2 },
    ]);
  });
});

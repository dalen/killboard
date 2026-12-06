import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  readCharacterSourceJson,
  readCharacterSourceText,
} from './characterSourceRequests';

afterEach(() => vi.unstubAllGlobals());

describe('shared character source requests', () => {
  it('downloads and parses a shared snapshot once across concurrent and warm reads', async () => {
    const snapshot = { parts: {} };
    const json = vi.fn().mockResolvedValue(snapshot);
    const fetch = vi.fn().mockResolvedValue({ ok: true, json });
    vi.stubGlobal('fetch', fetch);

    const url = '/source-request-test/figures.json';
    const [armory, gearPreview] = await Promise.all([
      readCharacterSourceJson(url, new AbortController().signal),
      readCharacterSourceJson(url),
    ]);
    expect(armory).toBe(snapshot);
    expect(gearPreview).toBe(armory);
    expect(await readCharacterSourceJson(url)).toBe(snapshot);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(url);
    expect(json).toHaveBeenCalledTimes(1);
  });

  it('lets a cancelled viewer leave without rejecting another viewer’s read', async () => {
    let finish!: (value: Response) => void;
    const fetch = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetch);

    const url = '/source-request-test/anim_matrix.csv';
    const controller = new AbortController();
    const armory = readCharacterSourceText(url, controller.signal);
    const gearPreview = readCharacterSourceText(url);
    controller.abort();
    await expect(armory).rejects.toMatchObject({ name: 'AbortError' });
    finish(new Response('0,1'));
    await expect(gearPreview).resolves.toBe('0,1');
    expect(fetch).toHaveBeenCalledExactlyOnceWith(url);
  });

  it('retries an unsuccessful source read on the next request', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ parts: {} })));
    vi.stubGlobal('fetch', fetch);

    const url = '/source-request-test/retry.json';
    await expect(readCharacterSourceJson(url)).rejects.toThrow('HTTP 503');
    await expect(readCharacterSourceJson(url)).resolves.toEqual({ parts: {} });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

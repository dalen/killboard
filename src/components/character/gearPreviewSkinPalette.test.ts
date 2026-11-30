import { describe, expect, it } from 'vitest';
import { resolveSkinPaletteTint } from './gearPreviewSkinPalette';

describe('skin palette material tint', () => {
  it('keeps the source material neutral when the selected swatch is the baseline', () => {
    expect(resolveSkinPaletteTint('#806040', '#806040')).toEqual([1, 1, 1]);
  });

  it('returns a linear-light multiplier for the entire base skin atlas', () => {
    const tint = resolveSkinPaletteTint('#c08040', '#806040');
    expect(tint).toBeDefined();
    expect(tint?.[0]).toBeGreaterThan(1);
    expect(tint?.[1]).toBeGreaterThan(1);
    expect(tint?.[2]).toBe(1);
  });

  it('leaves invalid or black baseline colors untouched', () => {
    expect(resolveSkinPaletteTint(undefined, '#806040')).toBeUndefined();
    expect(resolveSkinPaletteTint('#806040', '#000000')).toBeUndefined();
  });
});

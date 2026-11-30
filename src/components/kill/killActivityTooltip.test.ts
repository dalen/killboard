import { describe, expect, it } from 'vitest';
import { getClampedActivityTooltipTop } from './killActivityTooltip';

describe('Kill Activity tooltip placement', () => {
  it('keeps a tooltip within the panel when the requested position fits', () => {
    expect(getClampedActivityTooltipTop(30, 100, 400, 250, 100)).toBe(30);
  });

  it('moves a tooltip above its requested position to avoid the next section', () => {
    const top = getClampedActivityTooltipTop(80, 100, 400, 250, 100);

    expect(top).toBe(44);
    expect(250 + top + 100).toBe(394);
  });

  it('keeps a tooltip below the panel header when the requested position is too high', () => {
    const top = getClampedActivityTooltipTop(-180, 100, 400, 250, 100);

    expect(top).toBe(-144);
    expect(250 + top).toBe(106);
  });
});

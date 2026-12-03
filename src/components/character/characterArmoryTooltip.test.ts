import { describe, expect, it } from 'vitest';
import {
  getArmoryTooltipDyeDetails,
  getArmoryTooltipPosition,
} from './characterArmoryTooltip';
import type { ArmoryTooltipDyeSource } from './characterArmoryTooltip';

const dye = (name: string, hex: string) => ({
  name,
  diffuse: { hex },
});

describe('Armory tooltip dye details', () => {
  it('shows only an applied primary dye', () => {
    const appliedPrimary = dye('Ruby Red', '#b32b34');
    expect(
      getArmoryTooltipDyeDetails({
        primaryDye: appliedPrimary,
        secondaryDye: null,
      }),
    ).toEqual([{ channel: 'primary', dye: appliedPrimary }]);
  });

  it('shows only an applied secondary dye', () => {
    const appliedSecondary = dye('Storm Blue', '#335e91');
    expect(
      getArmoryTooltipDyeDetails({
        primaryDye: null,
        secondaryDye: appliedSecondary,
      }),
    ).toEqual([{ channel: 'secondary', dye: appliedSecondary }]);
  });

  it('shows both applied dyes when both channels are dyed', () => {
    const primary = dye('Ruby Red', '#b32b34');
    const secondary = dye('Storm Blue', '#335e91');
    expect(
      getArmoryTooltipDyeDetails({
        primaryDye: primary,
        secondaryDye: secondary,
      }),
    ).toEqual([
      { channel: 'primary', dye: primary },
      { channel: 'secondary', dye: secondary },
    ]);
  });

  it('does not fall back to base colours when neither channel has an applied dye', () => {
    expect(
      getArmoryTooltipDyeDetails({
        primaryDye: null,
        secondaryDye: null,
        item: {
          basePrimaryDye: dye('Default Red', '#6c252b'),
          baseSecondaryDye: dye('Default Blue', '#283c58'),
        },
      } as unknown as ArmoryTooltipDyeSource),
    ).toEqual([]);
  });
});

describe('Armory tooltip positioning', () => {
  it('keeps a tall tooltip within the viewport when the equipped slot is low', () => {
    expect(
      getArmoryTooltipPosition(
        { left: 180, right: 222, top: 512 },
        { height: 548 },
        { width: 1440, height: 1000 },
      ),
    ).toEqual({ left: 230, top: 444, width: 312, maxHeight: 680 });
  });

  it('clamps tooltip width and left position on a narrow screen', () => {
    const position = getArmoryTooltipPosition(
      { left: 250, right: 292, top: 500 },
      { height: 360 },
      { width: 390, height: 844 },
    );

    expect(position.width).toBe(312);
    expect(position.left).toBe(8);
    expect(position.left + position.width).toBeLessThanOrEqual(382);
    expect(
      position.top + Math.min(360, position.maxHeight),
    ).toBeLessThanOrEqual(836);
  });
});

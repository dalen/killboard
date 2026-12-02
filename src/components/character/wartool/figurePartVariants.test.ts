import { describe, expect, it } from 'vitest';
import {
  figurePartAllowsVariants,
  resolveFigureVariantMask,
  resolveUnderwearVariantRequest,
} from './figurePartVariants';

describe('FigurePart variant masks', () => {
  it('keeps independent requested states in separate nibbles', () => {
    expect(resolveFigureVariantMask([0x2, 0x40])).toBe(0x1111_1142);
  });

  it('lets the last nonzero request override only its own nibble', () => {
    expect(resolveFigureVariantMask([0x2, 0x4, 0x20])).toBe(0x1111_1124);
  });

  it('preserves unsigned high-bit masks and accepts all-state entries', () => {
    const requested = 0x8111_1111;
    expect(figurePartAllowsVariants(0xffff_ffff, requested)).toBe(true);
    expect(figurePartAllowsVariants(0x8111_1111, requested)).toBe(true);
    expect(figurePartAllowsVariants(0x0111_1111, requested)).toBe(false);
  });

  it('requires every requested state bit to be present', () => {
    expect(figurePartAllowsVariants(0x0000_00f2, 0x0000_0012)).toBe(true);
    expect(figurePartAllowsVariants(0x0000_00f2, 0x0000_0014)).toBe(false);
  });

  it('paints the full underwear variant only with both underlayers selected', () => {
    const underwearDecalVariants = 0xffff_ff1f;
    expect(
      figurePartAllowsVariants(
        underwearDecalVariants,
        resolveFigureVariantMask([]),
      ),
    ).toBe(true);
    for (const request of [0x20, 0x40, 0x80]) {
      expect(
        figurePartAllowsVariants(
          underwearDecalVariants,
          resolveFigureVariantMask([request]),
        ),
      ).toBe(false);
    }
  });

  it('applies original client underwear selection for worn armor slots', () => {
    expect(resolveUnderwearVariantRequest([])).toBe(0);
    expect(resolveUnderwearVariantRequest([20])).toBe(0x80);
    expect(resolveUnderwearVariantRequest([25])).toBe(0x20);
    expect(resolveUnderwearVariantRequest([26])).toBe(0x40);
    expect(resolveUnderwearVariantRequest([25, 26])).toBe(0x80);
  });
});

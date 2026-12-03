type DyeColour = {
  name: string;
  diffuse: { hex: string };
};

export type ArmoryTooltipDyeDetail = {
  channel: 'primary' | 'secondary';
  dye: DyeColour;
};

export type ArmoryTooltipDyeSource = {
  primaryDye?: DyeColour | null;
  secondaryDye?: DyeColour | null;
};

export type ArmoryTooltipPosition = {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
};

export const getArmoryTooltipPosition = (
  slot: Pick<DOMRect, 'left' | 'right' | 'top'>,
  popup: Pick<DOMRect, 'height'>,
  viewport: { width: number; height: number },
): ArmoryTooltipPosition => {
  const margin = 8;
  const gap = 8;
  const width = Math.min(312, viewport.width - margin * 2);
  const rightSpace = viewport.width - slot.right - gap - margin;
  const leftSpace = slot.left - gap - margin;
  const preferRight = rightSpace >= width || rightSpace >= leftSpace;
  const requestedLeft = preferRight
    ? slot.right + gap
    : slot.left - width - gap;
  const left = Math.max(
    margin,
    Math.min(requestedLeft, viewport.width - width - margin),
  );
  const maxHeight = Math.min(
    viewport.height * 0.68,
    viewport.height - margin * 2,
  );
  const visibleHeight = Math.min(popup.height, maxHeight);
  const top = Math.max(
    margin,
    Math.min(slot.top, viewport.height - visibleHeight - margin),
  );

  return { left, top, width, maxHeight };
};

export const getArmoryTooltipDyeDetails = (
  source: ArmoryTooltipDyeSource,
): ArmoryTooltipDyeDetail[] => {
  const details: ArmoryTooltipDyeDetail[] = [];
  const channels = [
    {
      channel: 'primary' as const,
      dye: source.primaryDye,
    },
    {
      channel: 'secondary' as const,
      dye: source.secondaryDye,
    },
  ];

  for (const { channel, dye } of channels) {
    if (dye) {
      details.push({ channel, dye });
    }
  }

  return details;
};

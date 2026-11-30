export const getClampedActivityTooltipTop = (
  requestedTop: number,
  panelTop: number,
  panelBottom: number,
  chartWrapTop: number,
  tooltipHeight: number,
  gap = 6,
): number => {
  const minimumTop = panelTop + gap - chartWrapTop;
  const maximumTop = panelBottom - tooltipHeight - gap - chartWrapTop;

  if (maximumTop < minimumTop) {
    return minimumTop;
  }

  return Math.min(Math.max(requestedTop, minimumTop), maximumTop);
};

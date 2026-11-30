interface ActivityPointLike {
  hour: unknown;
  total: number;
}

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

export const isDailyPeakRange = (rangeMilliseconds: number): boolean =>
  rangeMilliseconds > DAY_MILLISECONDS;

export const getActivityChartPoints = <T extends ActivityPointLike>(
  points: readonly T[],
  dailyPeak: boolean,
  getDisplayDate: (point: T) => string,
): T[] => {
  if (!dailyPeak) {
    return [...points];
  }

  const pointsByDate = new Map<string, T[]>();
  for (const point of points) {
    const date = getDisplayDate(point);
    pointsByDate.set(date, [...(pointsByDate.get(date) ?? []), point]);
  }

  return [...pointsByDate.values()].map((datePoints) =>
    datePoints.reduce((peak, point) =>
      point.total > peak.total ? point : peak,
    ),
  );
};

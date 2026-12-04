export const GUILD_OVERVIEW_PERIODS = [7, 30, 90] as const;

export type GuildOverviewPeriod = (typeof GUILD_OVERVIEW_PERIODS)[number];

export type GuildOverviewDateWindows = {
  previousFrom: string;
  from: string;
  to: string;
};

export const getGuildOverviewDateWindows = (
  period: GuildOverviewPeriod,
  now = new Date(),
): GuildOverviewDateWindows => {
  const periodMilliseconds = period * 24 * 60 * 60 * 1000;
  const end = now.getTime();
  return {
    previousFrom: new Date(end - 2 * periodMilliseconds).toISOString(),
    from: new Date(end - periodMilliseconds).toISOString(),
    to: now.toISOString(),
  };
};

export const getGuildOverviewCountChange = (
  current: number,
  previous: number,
): string => {
  const change = current - previous;
  return `${change > 0 ? '+' : ''}${change.toLocaleString()}`;
};

export const getGuildOverviewPeriod = (
  search: URLSearchParams,
): GuildOverviewPeriod => {
  const requested = Number(search.get('period'));
  return GUILD_OVERVIEW_PERIODS.find((days) => days === requested) ?? 30;
};

export const withGuildOverviewPeriod = (
  search: URLSearchParams,
  period: GuildOverviewPeriod,
): URLSearchParams => {
  const next = new URLSearchParams(search);
  next.set('period', String(period));
  return next;
};

export const GUILD_OVERVIEW_PERIODS = [7, 30, 90] as const;

export type GuildOverviewPeriod = (typeof GUILD_OVERVIEW_PERIODS)[number];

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

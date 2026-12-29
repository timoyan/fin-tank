/** GET /api/stats/net-worth body + client mapping. */

export type NetWorthApiResponse = {
  tanks: number;
  portfolio: number;
  shared_books: number;
  total: number;
};

export type NetWorthParts = {
  tanks: number;
  portfolio: number;
  sharedBooks: number;
  total: number;
};

export function netWorthFromApi(data: NetWorthApiResponse): NetWorthParts {
  return {
    tanks: Number(data.tanks) || 0,
    portfolio: Number(data.portfolio) || 0,
    sharedBooks: Number(data.shared_books) || 0,
    total: Number(data.total) || 0,
  };
}

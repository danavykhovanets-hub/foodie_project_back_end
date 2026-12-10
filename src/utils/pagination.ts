export const getSkip = (page: number, limit: number) => (page - 1) * limit;

export const buildPaginationMeta = (
  total: number,
  page: number,
  limit: number,
) => ({
  total,
  page,
  totalPages: Math.ceil(total / limit),
  perPage: limit,
});

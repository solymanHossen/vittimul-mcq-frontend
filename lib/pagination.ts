export interface PaginationMeta {
  page: number
  pageSize: number
  total: number
  totalPages: number
  hasMore: boolean
}

export function parsePaginationParams(
  searchParams: URLSearchParams,
  defaultPageSize = 12,
  maxPageSize = 60
): { page: number; pageSize: number; skip: number } {
  const rawPage = Number(searchParams.get("page"))
  const rawSize = Number(
    searchParams.get("pageSize") ?? searchParams.get("limit")
  )
  const page =
    Number.isFinite(rawPage) && rawPage >= 1 ? Math.trunc(rawPage) : 1
  const pageSize =
    Number.isFinite(rawSize) && rawSize >= 1
      ? Math.min(Math.trunc(rawSize), maxPageSize)
      : defaultPageSize
  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
  }
}

export function buildPaginationMeta(
  total: number,
  page: number,
  pageSize: number
): PaginationMeta {
  const safeTotal = Math.max(0, Math.trunc(total))
  const totalPages = Math.max(1, Math.ceil(safeTotal / pageSize))
  const safePage = Math.min(Math.max(1, page), totalPages)
  return {
    page: safePage,
    pageSize,
    total: safeTotal,
    totalPages,
    hasMore: safePage < totalPages,
  }
}

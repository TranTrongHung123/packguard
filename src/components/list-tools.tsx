import { Button } from './ui/button'

export function Pagination({
  total,
  page,
  setPage,
  size = 12,
}: {
  total: number
  page: number
  setPage: (page: number) => void
  size?: number
}) {
  const pages = Math.ceil(total / size)
  if (pages <= 1 && !page) return null
  function go(next: number) {
    setPage(next)
    window.scrollTo(0, 0)
  }
  return (
    <nav className="pagination" aria-label="Phân trang">
      <Button variant="outline" size="sm" disabled={!page} onClick={() => go(page - 1)}>
        Trang trước
      </Button>
      <span>
        {page + 1} / {Math.max(page + 1, pages)}
      </span>
      <Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => go(page + 1)}>
        Trang sau
      </Button>
    </nav>
  )
}

export function StatusFilters({
  options,
  current,
  choose,
}: {
  options: { key: string; label: string; count?: number }[]
  current: string
  choose: (key: string) => void
}) {
  return (
    <div className="filter-pills" role="group" aria-label="Lọc theo trạng thái">
      {options.map(({ key, label, count }) => (
        <button key={key} type="button" aria-pressed={key === current} onClick={() => choose(key)}>
          {label}
          {count !== undefined && <span>{count}</span>}
        </button>
      ))}
    </div>
  )
}

export function SearchField({ value, update }: { value: string; update: (value: string) => void }) {
  return (
    <label className="field code-search">
      <span className="sr-only">Tìm theo mã vận đơn</span>
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <circle cx="10" cy="10" r="7" />
        <path d="m15 15 6 6" />
      </svg>
      <input
        type="search"
        maxLength={80}
        autoCapitalize="none"
        autoCorrect="off"
        placeholder="Tìm theo mã vận đơn"
        value={value}
        onChange={(event) => update(event.target.value)}
      />
    </label>
  )
}

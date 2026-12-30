import { useRef } from 'react'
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
  const nav = useRef<HTMLElement>(null)
  const pages = Math.ceil(total / size)
  if (pages <= 1 && !page) return null
  function go(next: number) {
    setPage(next)
    const region = nav.current?.closest('[data-scroll-region]')
    if (region) region.scrollTo(0, 0)
    else window.scrollTo(0, 0)
  }
  return (
    <nav ref={nav} className="pagination" aria-label="Phân trang">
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

export function SearchField({
  value,
  update,
  label = 'Tìm mã vận đơn',
  maxLength = 80,
}: {
  value: string
  update: (value: string) => void
  label?: string
  maxLength?: number
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="field code-search">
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
        ref={input}
        type="search"
        maxLength={maxLength}
        autoCapitalize="none"
        autoCorrect="off"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => update(event.target.value)}
      />
      {value && (
        <button
          type="button"
          className="clear-search"
          aria-label="Xóa tìm kiếm"
          onClick={() => {
            update('')
            input.current?.focus()
          }}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M6 18 18 6" />
          </svg>
        </button>
      )}
    </div>
  )
}

export function RefreshButton({ disabled, reload }: { disabled: boolean; reload: () => void }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled}
      onClick={reload}
      className="refresh-list"
      aria-label="Làm mới"
      title="Làm mới"
    >
      <svg
        width="19"
        height="19"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        aria-hidden="true"
      >
        <path d="M20 5v6h-6M4 19v-6h6M5 9a8 8 0 0 1 14-2l1 4M19 15a8 8 0 0 1-14 2l-1-4" />
      </svg>
      <span>Làm mới</span>
    </Button>
  )
}

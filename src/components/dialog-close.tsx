import { Button } from './ui/button'

export function DialogClose({ close }: { close: () => void }) {
  return (
    <Button className="sheet-close" variant="outline" size="sm" aria-label="Đóng" onClick={close}>
      <svg
        width="19"
        height="19"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d="m6 6 12 12M6 18 18 6" />
      </svg>
      <span>Đóng</span>
    </Button>
  )
}

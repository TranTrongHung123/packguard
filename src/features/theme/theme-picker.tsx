import { useContext } from 'react'
import { ThemeContext } from './theme'

const options = [
  {
    value: 'light',
    label: 'Sáng',
    icon: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
      </>
    ),
  },
  {
    value: 'dark',
    label: 'Tối',
    icon: <path d="M20.8 13.5A9 9 0 0 1 10.5 3.2a9 9 0 1 0 10.3 10.3Z" />,
  },
  {
    value: 'system',
    label: 'Hệ thống',
    icon: (
      <>
        <rect x="2" y="4" width="20" height="13" rx="2.5" />
        <path d="M12 17v4m-4 0h8" />
      </>
    ),
  },
] as const

export function ThemePicker() {
  const theme = useContext(ThemeContext)
  if (!theme) throw new Error('ThemeContext is required')

  return (
    <fieldset className="theme-picker">
      <legend>Giao diện</legend>
      <div className="theme-options">
        {options.map(({ value, label, icon }) => (
          <label key={value}>
            <input
              className="sr-only"
              type="radio"
              name="theme"
              value={value}
              checked={theme.preference === value}
              onChange={() => theme.choose(value)}
            />
            <span>
              <svg
                width="21"
                height="21"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {icon}
              </svg>
              {label}
            </span>
          </label>
        ))}
      </div>
      {!theme.saved && (
        <p className="hint mt-2" role="status">
          Lựa chọn này sẽ mất khi tải lại trang.
        </p>
      )}
    </fieldset>
  )
}

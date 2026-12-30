import type { ReactNode } from 'react'

type EmployeeWorkspaceProps = {
  title: string
  employeeCode?: string
  onSyncSlot?: (slot: HTMLDivElement | null) => void
  actions?: ReactNode
  controls?: ReactNode
  children: ReactNode
}

// The camera swaps navigation for the shutter without changing the space available to the page.
export function EmployeeWorkspace({
  title,
  employeeCode,
  onSyncSlot,
  actions,
  controls,
  children,
}: EmployeeWorkspaceProps) {
  return (
    <main className="workspace employee-workspace">
      <header className="employee-header">
        <img src="/app-icon.svg?v=2" alt="" width="28" height="28" />
        <h1>{title}</h1>
        {employeeCode && (
          <span className="employee-code" title={employeeCode}>
            {employeeCode}
          </span>
        )}
        <div className="sync-slot" ref={onSyncSlot} />
        {actions}
      </header>
      <div className="employee-body">
        {children}
        {controls}
      </div>
    </main>
  )
}

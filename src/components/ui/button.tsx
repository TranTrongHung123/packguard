import type { ComponentProps } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../../lib/utils'

const variants = cva(
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:pointer-events-none disabled:opacity-45 select-none shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-emerald-800 text-white shadow-xs hover:bg-emerald-900 active:bg-emerald-950',
        secondary:
          'border border-emerald-200 bg-emerald-50/90 text-emerald-900 hover:bg-emerald-100/90 active:bg-emerald-200/70',
        outline:
          'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 active:bg-slate-100',
        warning:
          'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100/80 active:bg-amber-200/60',
        danger:
          'bg-red-600 text-white shadow-xs hover:bg-red-700 active:bg-red-800',
        dangerOutline:
          'border border-red-200 bg-red-50/80 text-red-700 hover:bg-red-100/80 hover:border-red-300 active:bg-red-200/60',
        ghost:
          'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
      },
      size: {
        default: 'min-h-11 px-4 py-2.5 text-sm',
        sm: 'min-h-9 rounded-lg px-3.5 py-1.5 text-xs',
        xs: 'min-h-8 rounded-lg px-2.5 py-1 text-xs',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ComponentProps<'button'> &
  VariantProps<typeof variants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'button'
  return (
    <Component
      data-slot="button"
      className={cn(variants({ variant, size, className }))}
      {...props}
    />
  )
}

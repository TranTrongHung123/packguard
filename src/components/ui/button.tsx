import type { ComponentProps } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../../lib/utils'

const variants = cva(
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-[background-color,filter] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:bg-raised disabled:text-muted disabled:border-transparent active:brightness-90 select-none shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-white shadow-xs hover:brightness-95',
        secondary: 'border border-tint-stroke bg-tint text-accent hover:brightness-95',
        outline: 'border border-stroke bg-surface text-ink hover:bg-raised',
        warning: 'border border-warning/35 bg-warning-bg text-warning hover:brightness-95',
        danger: 'bg-red-700 text-white shadow-xs hover:bg-red-800',
        dangerOutline: 'border border-danger-stroke bg-danger-bg text-danger hover:brightness-95',
        ghost: 'text-accent hover:bg-raised',
      },
      size: {
        default: 'min-h-11 px-4 py-2.5 text-sm',
        sm: 'min-h-11 sm:min-h-10 rounded-lg px-3 py-2 text-[13px]',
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
      data-variant={variant ?? 'default'}
      className={cn(variants({ variant, size, className }))}
      {...props}
    />
  )
}

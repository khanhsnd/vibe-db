import type { ButtonHTMLAttributes, ReactNode } from 'react'

import { cn } from '@/lib/cn'

type Variant = 'primary' | 'default' | 'subtle' | 'toolbar' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover border-transparent',
  default: 'bg-elevated text-fg border-line-strong hover:bg-hover',
  subtle: 'bg-transparent text-muted border-transparent hover:bg-hover hover:text-fg',
  /** A bar's own action: borderless like `subtle`, but in full foreground, so a word on a bar of
      them reads at the same strength as the rest of the window. */
  toolbar: 'bg-transparent text-fg border-transparent hover:bg-hover',
  danger: 'bg-transparent text-danger border-line-strong hover:bg-danger-subtle',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  icon?: ReactNode
}

export function Button({ variant = 'default', icon, className, children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2.5',
        'text-sm font-medium whitespace-nowrap transition-colors',
        'disabled:pointer-events-none disabled:opacity-45',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </button>
  )
}

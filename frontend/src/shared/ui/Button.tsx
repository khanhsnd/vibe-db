import type { ButtonHTMLAttributes, ReactNode } from 'react'

import { cn } from '@/lib/cn'

type Variant = 'primary' | 'default' | 'subtle' | 'toolbar' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent-solid text-on-accent hover:bg-accent-solid-hover border-transparent',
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
        // A toggle that is **on** says so by shape as well as colour — an accent border round an
        // accent-tinted surface, in full foreground — whatever its variant. The selected surface
        // alone was a shade away from the bar it sat on, and a reader could not tell a pressed
        // Cell Editor from one that was not.
        'aria-pressed:border-accent aria-pressed:bg-accent-subtle aria-pressed:text-fg',
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </button>
  )
}

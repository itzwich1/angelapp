const sizes = { sm: 'h-8 w-8 text-[13px]', md: 'h-11 w-11 text-base', lg: 'h-16 w-16 text-2xl' }

export function Avatar({ name, size = 'md' }: { name: string; size?: keyof typeof sizes }) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full border border-field bg-surface font-display text-ink ${sizes[size]}`}
    >
      {[...name][0]?.toUpperCase()}
    </span>
  )
}

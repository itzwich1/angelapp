import type { ReactNode } from 'react'

export function Screen({ children, withTabs = true }: { children: ReactNode; withTabs?: boolean }) {
  return (
    <main
      className={`mx-auto min-h-dvh max-w-md px-7 ${withTabs ? 'pb-[calc(env(safe-area-inset-bottom)+180px)]' : 'pb-[calc(env(safe-area-inset-bottom)+120px)]'}`}
      style={{ paddingTop: 'max(env(safe-area-inset-top), 0px)' }}
    >
      {children}
    </main>
  )
}

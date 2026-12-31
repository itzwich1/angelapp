import { API } from '../lib/api'
import { CameraIcon, CupIcon, FishIcon, FriendsIcon, HomeIcon } from './Icons'

const tabs = [
  { href: '#/', key: '', label: 'Start', Icon: HomeIcon },
  { href: '#/fang/neu', key: 'fang', label: 'Fang', Icon: CameraIcon },
  // Ohne Server gibt es keine Freunde, dann bleibt der Reiter weg
  ...(API ? [{ href: '#/freunde', key: 'freunde', label: 'Freunde', Icon: FriendsIcon }] : []),
  { href: '#/turniere', key: 'turniere', label: 'Turniere', Icon: CupIcon },
  { href: '#/arten', key: 'arten', label: 'Arten', Icon: FishIcon },
]

export function TabBar({ active }: { active: string }) {
  return (
    <nav
      aria-label="Hauptnavigation"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 backdrop-blur pb-safe"
    >
      <div className="mx-auto grid max-w-md auto-cols-fr grid-flow-col pt-2.5 pb-2">
        {tabs.map(({ href, key, label, Icon }) => {
          const current = active === key
          return (
            <a
              key={label}
              href={href}
              aria-current={current ? 'page' : undefined}
              className={`flex min-h-11 flex-col items-center gap-1 text-[11px] ${current ? 'text-ink' : 'text-muted'}`}
            >
              <Icon />
              {label}
            </a>
          )
        })}
      </div>
    </nav>
  )
}

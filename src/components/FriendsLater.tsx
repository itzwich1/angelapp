import { UserIcon } from './Icons'

/** Platzhalter, bis Freunde eingeladen werden können */
export function FriendsLater() {
  return (
    <div className="flex items-center gap-3.5 rounded-[14px] border border-dashed border-field p-3.5 text-muted">
      <UserIcon />
      <div>
        <div className="text-[15px]">Freunde einladen</div>
        <div className="mt-0.5 text-xs">Kommt in einer späteren Version</div>
      </div>
    </div>
  )
}

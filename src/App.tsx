import { useRoute } from './lib/router'
import { TabBar } from './components/TabBar'
import { Dashboard } from './screens/Dashboard'
import { CatchForm } from './screens/CatchForm'
import { CatchDetail } from './screens/CatchDetail'
import { TournamentList } from './screens/TournamentList'
import { TournamentForm } from './screens/TournamentForm'
import { TournamentDetail } from './screens/TournamentDetail'
import { TournamentAssign } from './screens/TournamentAssign'
import { AddFriend } from './screens/AddFriend'
import { FriendCatch } from './screens/FriendCatch'
import { FriendProfile } from './screens/FriendProfile'
import { FriendsFeed } from './screens/FriendsFeed'
import { FinishLogin, SignedIn } from './screens/SignIn'
import { SpeciesList } from './screens/SpeciesList'
import { SpeciesDetail } from './screens/SpeciesDetail'

export default function App() {
  const [section = '', id, action, sub] = useRoute()
  const num = id ? Number(id) : NaN

  let screen
  let tabs = true
  if (section === 'fang' && id === 'neu') {
    // #/fang/neu/<Turnier> kommt aus einem Turnier und wählt es vor
    screen = <CatchForm key="neu" forTournament={action ? Number(action) : undefined} />
    tabs = false
  } else if (section === 'fang' && Number.isFinite(num) && action === 'bearbeiten') {
    screen = <CatchForm key={`edit-${num}`} editId={num} />
    tabs = false
  } else if (section === 'fang' && Number.isFinite(num)) {
    screen = <CatchDetail id={num} />
  } else if (section === 'turniere' && id === 'neu') {
    screen = <TournamentForm key="neu" />
    tabs = false
  } else if (section === 'turniere' && Number.isFinite(num) && action === 'bearbeiten') {
    screen = <TournamentForm key={`edit-${num}`} editId={num} />
    tabs = false
  } else if (section === 'turniere' && Number.isFinite(num) && action === 'zuordnen') {
    screen = <TournamentAssign key={num} id={num} />
    tabs = false
  } else if (section === 'turniere' && Number.isFinite(num)) {
    screen = <TournamentDetail id={num} />
  } else if (section === 'turniere') {
    screen = <TournamentList />
  } else if (section === 'anmelden') {
    screen = <FinishLogin key={action} status={id} value={action ?? ''} />
  } else if (section === 'freunde') {
    screen = (
      <SignedIn>
        {id === 'hinzufuegen' ? (
          <AddFriend />
        ) : id === 'fang' && action && sub ? (
          <FriendCatch key={sub} owner={action} id={sub} />
        ) : id ? (
          <FriendProfile key={id} id={id} />
        ) : (
          <FriendsFeed />
        )}
      </SignedIn>
    )
  } else if (section === 'arten' && Number.isFinite(num)) {
    screen = <SpeciesDetail id={num} />
  } else if (section === 'arten') {
    screen = <SpeciesList />
  } else {
    screen = <Dashboard />
  }

  const active = section === 'freunde' || section === 'anmelden' ? 'freunde' : section === 'turniere' ? 'turniere' : section === 'arten' || (section === 'fang' && id !== 'neu') ? 'arten' : section === 'fang' ? 'fang' : ''
  return (
    <>
      {screen}
      {tabs && <TabBar active={active} />}
    </>
  )
}

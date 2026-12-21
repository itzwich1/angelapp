import { useRoute } from './lib/router'
import { TabBar } from './components/TabBar'
import { Dashboard } from './screens/Dashboard'
import { CatchForm } from './screens/CatchForm'
import { CatchDetail } from './screens/CatchDetail'
import { SpeciesList } from './screens/SpeciesList'
import { SpeciesDetail } from './screens/SpeciesDetail'

export default function App() {
  const [section = '', id, action] = useRoute()
  const num = id ? Number(id) : NaN

  let screen
  let tabs = true
  if (section === 'fang' && id === 'neu') {
    screen = <CatchForm key="neu" />
    tabs = false
  } else if (section === 'fang' && Number.isFinite(num) && action === 'bearbeiten') {
    screen = <CatchForm key={`edit-${num}`} editId={num} />
    tabs = false
  } else if (section === 'fang' && Number.isFinite(num)) {
    screen = <CatchDetail id={num} />
  } else if (section === 'arten' && Number.isFinite(num)) {
    screen = <SpeciesDetail id={num} />
  } else if (section === 'arten') {
    screen = <SpeciesList />
  } else {
    screen = <Dashboard />
  }

  const active = section === 'arten' || (section === 'fang' && id !== 'neu') ? 'arten' : section === 'fang' ? 'fang' : ''
  return (
    <>
      {screen}
      {tabs && <TabBar active={active} />}
    </>
  )
}

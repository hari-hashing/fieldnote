import { NavLink, Outlet } from 'react-router-dom'
import { useAtlasData } from '@/lib/data'

const NAV = [
  ['/atlas', 'Overview'],
  ['/atlas/papers', 'Paper library'],
  ['/atlas/opportunities', 'Research opportunities'],
  ['/atlas/archives', 'Weekly archives'],
  ['/atlas/prompt', 'Idea deep-dive lab'],
] as const

// Placeholder shell: replaced by the full atlas port in Phase 3.
export default function AtlasLayout() {
  const state = useAtlasData()
  return (
    <div className="p-8 font-sans">
      <p data-testid="freshness">
        {state.status === 'loading' && 'Loading research index…'}
        {state.status === 'error' && 'Data load failed'}
        {state.status === 'ready' &&
          `${state.data.papers.papers.length} papers · ${state.data.taxonomy.length} bins · ${state.data.opportunities.opportunities.length} opportunities · ${state.data.archives.length} archives`}
      </p>
      <nav className="my-4 flex gap-4">
        {NAV.map(([to, label]) => (
          <NavLink key={to} to={to} end className={({ isActive }) => (isActive ? 'font-bold underline' : 'underline')}>
            {label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  )
}

import { useSearchParams } from 'react-router-dom'

export function AtlasPlaceholder({ view }: { view: string }) {
  const [params] = useSearchParams()
  const bin = params.get('bin')
  return (
    <section>
      <h1 className="text-2xl font-bold">{view}</h1>
      <p>Placeholder route (Phase 3 ports this view).{bin ? ` bin=${bin}` : ''}</p>
    </section>
  )
}

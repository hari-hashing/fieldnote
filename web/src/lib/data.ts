import { useEffect, useState } from 'react'

/*
 * Runtime access to the JSON the daily CI job commits under data/.
 * These files are fetched (never imported), with the same relative paths as
 * the old assets/app.js, resolved against the page URL. With HashRouter the
 * route lives in the hash, so the page URL is always the site root.
 */

export interface Bin {
  id: string
  number: string
  name: string
  question: string
  description?: string
  keywords?: string[]
}

export interface Paper {
  id?: string
  title: string
  authors?: string
  first_published?: string
  latest_revision?: string
  year?: number
  abstract?: string
  contribution?: string
  paper_url?: string
  code_url?: string
  doi?: string
  status?: string
  venue?: string
  primary_bin?: string
  secondary_bins?: string[]
  tags?: string[]
  datasets?: string[]
  [key: string]: unknown
}

export interface PapersDb {
  schema_version?: number | string
  generated_at?: string
  last_ingestion?: string
  sources?: unknown
  papers: Paper[]
}

export interface Opportunity {
  id: string
  title: string
  bins: string[]
  score: number
  gap_score: number
  feasibility: number
  coverage_count: number
  problem: string
  hypothesis: string
  minimal_experiment: string
  resources?: string[]
  risks?: string
  novelty_caveat?: string
  evidence_ids?: string[]
  deliverable: string
}

export interface OpportunitiesDb {
  generated_at?: string
  method?: unknown
  opportunities: Opportunity[]
}

export interface ArchiveEntry {
  date: string
  file: string
  paper_count?: number
  period?: string
}

export interface ArchiveSnapshot {
  snapshot_date?: string
  date?: string
  period_start?: string
  period_end?: string
  coverage_note?: string
  papers?: Paper[]
  [key: string]: unknown
}

export interface AtlasData {
  papers: PapersDb
  taxonomy: Bin[]
  opportunities: OpportunitiesDb
  archives: ArchiveEntry[]
}

export type AtlasState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; data: AtlasData }

export const dataUrl = (path: string) => new URL(path, document.baseURI).href

const getJson = <T,>(path: string): Promise<T> => fetch(dataUrl(path)).then((r) => r.json() as Promise<T>)

async function loadAtlasData(): Promise<AtlasData> {
  // Same failure semantics as app.js: the three core files must parse;
  // manifest.json is optional and falls back to no archives.
  const [papers, taxonomy, opportunities, manifest] = await Promise.all([
    getJson<PapersDb>('data/papers.json'),
    getJson<Bin[]>('data/taxonomy.json'),
    getJson<OpportunitiesDb>('data/opportunities.json'),
    fetch(dataUrl('data/manifest.json'))
      .then((r) => (r.ok ? (r.json() as Promise<{ archives?: ArchiveEntry[] }>) : { archives: [] }))
      .catch(() => ({ archives: [] as ArchiveEntry[] })),
  ])
  return { papers, taxonomy, opportunities, archives: manifest.archives || [] }
}

// Fetched once per page load and shared by every component (and by the
// landing page, so navigating landing → atlas doesn't refetch).
let cached: Promise<AtlasData> | null = null
export function fetchAtlasData(): Promise<AtlasData> {
  if (!cached) {
    cached = loadAtlasData()
    cached.catch(() => {
      cached = null // allow a retry on the next mount
    })
  }
  return cached
}

export function useAtlasData(): AtlasState {
  const [state, setState] = useState<AtlasState>({ status: 'loading' })
  useEffect(() => {
    let alive = true
    fetchAtlasData().then(
      (data) => alive && setState({ status: 'ready', data }),
      (error) => {
        console.error(error)
        if (alive) setState({ status: 'error', error })
      },
    )
    return () => {
      alive = false
    }
  }, [])
  return state
}

/** Archives load on demand. `file` is the manifest path, e.g. data/archives/2026-12-06.json. */
export async function fetchArchive(file: string): Promise<ArchiveSnapshot> {
  const r = await fetch(dataUrl(file))
  if (!r.ok) throw new Error('Archive not available')
  return (await r.json()) as ArchiveSnapshot
}

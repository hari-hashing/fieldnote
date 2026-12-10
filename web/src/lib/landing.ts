import { useEffect, useState } from 'react'
import { dataUrl } from './data'

/*
 * data/landing.json: the landing page's only data file (it never fetches
 * papers.json). Built by scripts/build_site.py `landing_data()`; in dev the
 * Vite middleware runs that same function. Keep these types in step with it.
 */

export interface LandingCard {
  id: string
  title: string
  /** The bin's display name. */
  bin: string
  /** Position of the bin in taxonomy.json (and in `bins`). */
  bin_index: number
  year: number | null
  abstract: string
}

export interface LandingBin {
  id: string
  name: string
  /** Papers whose primary_bin is this bin. */
  count: number
}

/** [binA_index, binB_index, papers], smaller index first, strongest first. */
export type LandingBridge = [number, number, number]

export interface LandingData {
  stats: { papers: number; bins: number; opps: number }
  cards: LandingCard[]
  bins: LandingBin[]
  bridges: LandingBridge[]
}

export type LandingState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; data: LandingData }

let cached: Promise<LandingData> | null = null
export function fetchLandingData(): Promise<LandingData> {
  if (!cached) {
    cached = fetch(dataUrl('data/landing.json')).then((r) => {
      if (!r.ok) throw new Error(`landing.json: HTTP ${r.status}`)
      return r.json() as Promise<LandingData>
    })
    cached.catch(() => {
      cached = null // allow a retry on the next mount
    })
  }
  return cached
}

export function useLandingData(): LandingState {
  const [state, setState] = useState<LandingState>({ status: 'loading' })
  useEffect(() => {
    let alive = true
    fetchLandingData().then(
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

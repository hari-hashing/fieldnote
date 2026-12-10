import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'

// The landing page pulls in three.js / motion; keep it in its own chunk.
// The atlas is the original static site, served at ./atlas/ (see scripts/build_site.py).
const Landing = lazy(() => import('@/pages/Landing'))

export default function App() {
  return (
    <Routes>
      <Route
        index
        element={
          <Suspense fallback={<div className="min-h-svh bg-[#07080c]" />}>
            <Landing />
          </Suspense>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

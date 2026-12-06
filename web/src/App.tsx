import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import AtlasLayout from '@/pages/atlas/AtlasLayout'
import { AtlasPlaceholder } from '@/pages/atlas/AtlasPlaceholder'

// The landing page pulls in three.js / motion; keep it out of the atlas bundle.
const Landing = lazy(() => import('@/pages/Landing'))

export default function App() {
  return (
    <Routes>
      <Route
        index
        element={
          <Suspense fallback={null}>
            <Landing />
          </Suspense>
        }
      />
      <Route path="atlas" element={<AtlasLayout />}>
        <Route index element={<AtlasPlaceholder view="Overview" />} />
        <Route path="papers" element={<AtlasPlaceholder view="Paper library" />} />
        <Route path="opportunities" element={<AtlasPlaceholder view="Research opportunities" />} />
        <Route path="archives" element={<AtlasPlaceholder view="Archives" />} />
        <Route path="prompt" element={<AtlasPlaceholder view="Deep-dive prompt" />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

import { Link } from 'react-router-dom'

// Placeholder: replaced by the landing-react-src.zip port in Phase 2.
export default function Landing() {
  return (
    <main className="mx-auto max-w-2xl p-10 font-sans">
      <h1 className="text-3xl font-bold">Fieldnote</h1>
      <p className="mt-2 text-gray-600">Landing page placeholder (Phase 2).</p>
      <Link className="mt-6 inline-block underline" to="/atlas">
        Open the atlas
      </Link>
    </main>
  )
}

import { useState } from 'react'
import { motion } from 'motion/react'
import ParticleButton from '@/components/kokonutui/particle-button'
import { detectTimezone, subscribe } from '@/lib/newsletter'
import { fade } from './motion'

/*
 * Beta waitlist. For now this subscribes to the existing weekly newsletter
 * worker, with the same request body as the atlas form (assets/newsletter.js):
 * auto-detected timezone, Wednesday 9:00 delivery, explicit consent, and the
 * `company` honeypot left empty.
 */
export default function Waitlist() {
  const [email, setEmail] = useState('')
  const [consent, setConsent] = useState(false)
  const [company, setCompany] = useState('')
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null)

  async function submit() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setNote({ text: "That doesn't look like an email address.", ok: false })
      throw new Error('invalid')
    }
    if (!consent) {
      setNote({ text: 'Please tick the box to agree to receive Fieldnote emails.', ok: false })
      throw new Error('no consent')
    }
    setNote(null)
    try {
      const message = await subscribe({
        email: email.trim(),
        timezone: detectTimezone(),
        deliveryHour: 9,
        consent,
        company,
      })
      setNote({ text: message, ok: true })
      setEmail('')
      setConsent(false)
    } catch (err) {
      setNote({ text: (err instanceof Error && err.message) || 'Unable to subscribe right now.', ok: false })
      throw err
    }
  }

  return (
    <motion.form {...fade} onSubmit={(e) => e.preventDefault()} className="mt-8 flex flex-wrap gap-3" noValidate>
      <input
        type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@gmail.com"
        aria-label="Email address" autoComplete="email" maxLength={254}
        className="min-w-0 flex-[1_1_15rem] rounded-full border border-white/15 bg-white/[0.04] px-5 py-3.5 text-base text-ink outline-none transition focus:border-accent"
      />
      <ParticleButton
        type="submit"
        onClick={() => submit()}
        pendingLabel="Joining" successLabel="You're in" errorLabel="Try again"
        className="h-auto rounded-full bg-accent px-6 py-3.5 text-base font-semibold text-bg hover:bg-accent/90"
      >
        Join the beta
      </ParticleButton>
      <label className="flex basis-full cursor-pointer items-start gap-3 text-sm leading-relaxed text-muted">
        <input
          type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required
          className="mt-1 size-4 shrink-0 cursor-pointer accent-[#ffb86b]"
        />
        <span>I agree to receive Fieldnote emails, including the weekly research digest. I can unsubscribe at any time.</span>
      </label>
      {/* Honeypot: hidden from people and assistive tech; bots that fill it are dropped by the worker. */}
      <label aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
        Company
        <input name="company" tabIndex={-1} autoComplete="off" value={company} onChange={(e) => setCompany(e.target.value)} />
      </label>
      <div role="status" aria-live="polite" className={`basis-full text-sm ${note?.ok ? 'text-accent-2' : 'text-[#ff8a8a]'}`}>
        {note?.text}
      </div>
    </motion.form>
  )
}

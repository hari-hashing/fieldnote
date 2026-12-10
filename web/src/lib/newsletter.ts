import { NEWSLETTER_API } from './config'

/* Client for the newsletter worker. Request shape and messages match the
   original assets/newsletter.js. */

export interface SubscribeRequest {
  email: string
  timezone: string
  deliveryHour: number
  consent: boolean
  /** Honeypot: must stay empty for real visitors. */
  company: string
}

export const NOT_CONFIGURED_MESSAGE =
  'Newsletter subscriptions are not active yet. The site administrator must deploy the email service and configure its API URL.'

const apiBase = () => String(NEWSLETTER_API || '').trim().replace(/\/$/, '')

export const newsletterConfigured = () => apiBase() !== ''

export function detectTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

/** Resolves with the worker's success message; rejects with an Error carrying its error text. */
export async function subscribe(req: SubscribeRequest): Promise<string> {
  const api = apiBase()
  if (!api) throw new Error(NOT_CONFIGURED_MESSAGE)
  const response = await fetch(api + '/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: req.email,
      timezone: req.timezone,
      deliveryHour: req.deliveryHour,
      consent: req.consent,
      company: req.company,
    }),
  })
  const body = (await response.json().catch(() => ({}))) as { message?: string; error?: string }
  if (!response.ok) throw new Error(body.error || 'Subscription could not be created.')
  return body.message || 'Check your inbox to confirm your subscription.'
}

'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, LoaderCircle, RefreshCw, ShieldAlert } from 'lucide-react'

type AnchorStatus = 'anchoring' | 'confirmed' | 'disabled' | 'failed'

export default function AttendanceAnchorStatus({ recordId }: { recordId: string }) {
  const [status, setStatus] = useState<AnchorStatus>('anchoring')
  const [message, setMessage] = useState('')
  const [signature, setSignature] = useState<string | null>(null)
  const [canRetry, setCanRetry] = useState(true)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    async function anchor() {
      setStatus('anchoring')
      setMessage('')
      try {
        const response = await fetch('/api/solana/attendance-anchor', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ recordId }),
        })
        const result = await response.json()
        if (cancelled) return
        if (result.status === 'disabled') {
          setStatus('disabled')
          setMessage(result.message || 'Solana anchoring is currently disabled.')
        } else if (response.ok && result.status === 'confirmed') {
          setStatus('confirmed')
          setSignature(typeof result.signature === 'string' ? result.signature : null)
        } else {
          setStatus('failed')
          setCanRetry(result.retryable !== false)
          setMessage(result.message || 'The optional Solana proof could not be confirmed.')
        }
      } catch {
        if (!cancelled) {
          setStatus('failed')
          setMessage('The optional Solana service is unavailable. Attendance was saved normally.')
        }
      }
    }
    void anchor()
    return () => { cancelled = true }
  }, [recordId, attempt])

  return <section aria-label="Optional Solana attendance proof" className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
    {status === 'anchoring' && <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-slate-600"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />Anchoring an anonymous proof on Solana. Attendance is already saved.</p>}
    {status === 'confirmed' && <div role="status" aria-live="polite" className="flex items-start gap-2 text-sm text-emerald-800"><CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><div><p className="font-semibold">Anonymous proof anchored on Solana</p>{signature && <p className="mt-1 break-all font-mono text-xs text-emerald-700">{signature}</p>}</div></div>}
    {status === 'disabled' && <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-slate-600"><ShieldAlert className="size-4 shrink-0" aria-hidden="true" />{message} Attendance continues to work without blockchain.</p>}
    {status === 'failed' && <div role="status" aria-live="polite" className="flex flex-wrap items-center justify-between gap-3"><p className="flex items-center gap-2 text-sm text-amber-800"><ShieldAlert className="size-4 shrink-0" aria-hidden="true" />{message}</p>{canRetry && <button type="button" onClick={() => setAttempt((value) => value + 1)} className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-50"><RefreshCw className="size-3.5" aria-hidden="true" />Retry proof</button>}</div>}
  </section>
}

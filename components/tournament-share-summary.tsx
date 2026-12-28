'use client'

import { useState } from 'react'
import { Check, Copy, MessageCircle } from 'lucide-react'
import { buildWhatsAppLink } from '@/lib/whatsapp-messages'

/** Résumé du tournoi : aperçu, envoi sur WhatsApp ou copie. */
export function TournamentShareSummary({ message }: { message: string }) {
  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message)
      setCopied('ok')
    } catch {
      setCopied('failed')
    }
    window.setTimeout(() => setCopied(null), 3000)
  }

  return (
    <div className="space-y-2 rounded-2xl bg-[#121d45] p-4">
      <h4 className="font-condensed text-xl font-extrabold uppercase">Résumé du tournoi</h4>
      <details className="text-sm text-indigo-200">
        <summary className="min-h-8 cursor-pointer font-bold">Voir le message</summary>
        <p className="mt-2 whitespace-pre-wrap rounded-xl bg-[#0b1434] p-3 text-[13px] leading-relaxed text-white">{message}</p>
      </details>
      <div className="flex gap-2">
        {/* Le lien est construit au clic : il dépend de l'appareil. */}
        <button
          type="button"
          onClick={() => window.open(buildWhatsAppLink(message), '_blank', 'noopener,noreferrer')}
          className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-300 text-sm font-black text-emerald-950 transition active:scale-[0.98]"
        >
          <MessageCircle aria-hidden="true" className="size-4" />
          Partager sur WhatsApp
        </button>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#4b5fa8] bg-[#1b2a5e] px-4 text-sm font-bold"
        >
          {copied === 'ok' ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
          <span aria-live="polite">{copied === 'ok' ? 'Copié' : copied === 'failed' ? 'Échec' : 'Copier'}</span>
        </button>
      </div>
    </div>
  )
}

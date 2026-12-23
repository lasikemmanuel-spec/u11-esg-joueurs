import { playerName } from '@/lib/live-match-console-helpers'
import type { PublicPlayer } from '@/lib/players'

/** Avant le coup d'envoi d'un match du calendrier : titulaires et remplaçants de la feuille officielle. */
export function LiveMatchLineupPreview({
  starters,
  substitutes,
  players,
  refreshNotice,
}: {
  starters: number[]
  substitutes: number[]
  players: PublicPlayer[]
  refreshNotice: string
}) {
  return (
    <section className="mt-4 rounded-xl border border-emerald-300/25 bg-emerald-300/5 p-3 text-left" aria-label="Composition vérifiée avant le direct">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-black text-emerald-100">Titulaires et remplaçants</h3>
        <span className="text-[10px] font-semibold text-white/55">Feuille officielle du match</span>
      </div>
      {refreshNotice && (
        <p role="status" className="mb-2 rounded-lg bg-amber-300/15 px-2.5 py-2 text-[11px] font-bold text-amber-100">
          {refreshNotice}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <p className="mb-1 text-[10px] font-black uppercase tracking-wide text-sky-200">Titulaires ({starters.length})</p>
          <p className="text-[11px] leading-relaxed text-white/85">
            {starters.map((number) => playerName(players, number)).join(' · ')}
          </p>
        </div>
        <div>
          <p className="mb-1 text-[10px] font-black uppercase tracking-wide text-amber-200">Remplaçants ({substitutes.length})</p>
          <p className="text-[11px] leading-relaxed text-white/85">
            {substitutes.length > 0
              ? substitutes.map((number) => playerName(players, number)).join(' · ')
              : 'Aucun remplaçant enregistré'}
          </p>
        </div>
      </div>
    </section>
  )
}

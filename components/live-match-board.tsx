'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Hand, Undo2 } from 'lucide-react'
import { LiveMatchGoalSheet } from '@/components/live-match-goal-sheet'
import type { PublicPlayer } from '@/lib/players'
import { editLiveEvent } from '@/lib/live-match-controls'
import {
  formatPlayingTime,
  getLiveElapsedSeconds,
  getLiveKeeping,
  getLiveMinute,
  getLiveMinuteAtSecond,
  getLivePlayersOnPitch,
  insertLiveMatchEvent,
  type LiveMatchSession,
  type LiveMatchSummary,
} from '@/lib/live-match-shared'
import type { TournamentLiveContext } from '@/lib/tournaments-shared'

type Mode =
  | { kind: 'idle' }
  /** Premier joueur d'un changement : le chronomètre est pris à cette touche. */
  | { kind: 'sub'; number: number; onPitch: boolean; second: number }
  | { kind: 'scorer'; minute: number }
  | { kind: 'assist'; goalId: string; scorer: number }
  | { kind: 'keeper' }

type LastAction = { id: string; list: 'events' | 'keepers'; label: string }

/** Terrain et banc à toucher : changements, buts, passes et gardien. */
export function LiveMatchBoard({
  session,
  players,
  summary,
  tournamentContext,
  now,
  saving,
  error,
  onSave,
}: {
  session: LiveMatchSession
  players: PublicPlayer[]
  summary: LiveMatchSummary
  tournamentContext: TournamentLiveContext | null
  now: number
  saving: boolean
  error: string
  /** Enregistre si la chronologie reste valide ; renvoie false sinon. */
  onSave: (next: LiveMatchSession) => Promise<boolean>
}) {
  const [mode, setMode] = useState<Mode>({ kind: 'idle' })
  const [last, setLast] = useState<LastAction | null>(null)

  const playing = session.phase !== 'ready'
  const elapsed = getLiveElapsedSeconds(session, now)
  const onPitch = getLivePlayersOnPitch(session)
  const { keeper } = getLiveKeeping(session, now)
  const squad = [...session.starters, ...session.substitutes]
  const nameOf = (number: number) => players.find((player) => player.number === number)?.firstName ?? `N° ${number}`

  const secondsOf = (number: number) => {
    const item = summary.players.find((player) => player.number === number)
    if (item?.seconds !== undefined) return item.seconds
    if (!session.events.some((event) => event.kind === 'substitution')) return onPitch.has(number) ? elapsed : 0
    return (item?.minutes ?? 0) * 60
  }
  const totalOf = (number: number) =>
    secondsOf(number) + (tournamentContext?.previousPlayerTotals.find((total) => total.number === number)?.minutes ?? 0) * 60
  const bench = squad.filter((number) => !onPitch.has(number))
  const leastUsed = [...bench].sort((left, right) => totalOf(left) - totalOf(right))[0]

  const record = async (next: LiveMatchSession, action: LastAction) => {
    const saved = await onSave(next)
    if (saved) setLast(action)
    return saved
  }

  const substitute = (out: number, into: number, second: number) => {
    const id = crypto.randomUUID()
    void record(
      insertLiveMatchEvent(session, {
        id, kind: 'substitution', atSecond: second, minute: getLiveMinuteAtSecond(session, second), playerOut: out, playerIn: into,
      }),
      { id, list: 'events', label: `${formatPlayingTime(second)} · ${nameOf(into)} remplace ${nameOf(out)}` },
    )
  }

  const goal = async (side: 'for' | 'against', minute: number, scorer?: number) => {
    const id = crypto.randomUUID()
    const label = side === 'against' ? 'But adverse' : scorer === undefined ? 'But ESG' : `But de ${nameOf(scorer)}`
    setMode(scorer === undefined ? { kind: 'idle' } : { kind: 'assist', goalId: id, scorer })
    const saved = await record(
      insertLiveMatchEvent(session, { id, kind: 'goal', side, minute, ...(scorer === undefined ? {} : { scorerNumber: scorer }) }),
      { id, list: 'events', label: `${minute}′ · ${label}` },
    )
    // But refusé : on referme le panneau pour laisser voir le message d'erreur.
    if (!saved) setMode({ kind: 'idle' })
  }

  const assist = async (goalId: string, scorer: number, number: number) => {
    setMode({ kind: 'idle' })
    const event = session.events.find((item) => item.id === goalId)
    if (!event) return
    await record(
      editLiveEvent(session, goalId, { minute: event.minute, scorerNumber: String(scorer), assistNumber: String(number) }),
      { id: goalId, list: 'events', label: `${event.minute}′ · But de ${nameOf(scorer)}, passe de ${nameOf(number)}` },
    )
  }

  const takeGloves = (number: number) => {
    setMode({ kind: 'idle' })
    const id = crypto.randomUUID()
    void record(
      { ...session, keepers: [...(session.keepers ?? []), { id, atSecond: elapsed, number }] },
      { id, list: 'keepers', label: `${formatPlayingTime(elapsed)} · ${nameOf(number)} dans les buts` },
    )
  }

  const undo = async () => {
    if (!last) return
    const next = last.list === 'events'
      ? { ...session, events: session.events.filter((event) => event.id !== last.id) }
      : { ...session, keepers: (session.keepers ?? []).filter((item) => item.id !== last.id) }
    setMode({ kind: 'idle' })
    if (await onSave(next)) setLast(null)
  }

  const tap = (number: number) => {
    const isOn = onPitch.has(number)
    if (mode.kind === 'keeper') { if (isOn) takeGloves(number); return }
    if (!playing) return
    if (mode.kind !== 'sub' || mode.onPitch === isOn) {
      setMode(mode.kind === 'sub' && mode.number === number ? { kind: 'idle' } : { kind: 'sub', number, onPitch: isOn, second: elapsed })
      return
    }
    setMode({ kind: 'idle' })
    substitute(isOn ? number : mode.number, isOn ? mode.number : number, mode.second)
  }

  const hint = mode.kind === 'sub'
    ? `Chrono pris à ${formatPlayingTime(mode.second)}. Touche maintenant ${mode.onPitch ? 'l’entrant' : 'le sortant'}.`
    : mode.kind === 'keeper' ? 'Qui prend les gants ? Touche le joueur sur le terrain.'
          : !playing ? 'Choisis le gardien avant le coup d’envoi.'
            : leastUsed === undefined ? 'Touche un joueur pour faire un changement.'
              : `${nameOf(leastUsed)} a le moins joué sur le banc.`

  const token = (number: number) => {
    const isOn = onPitch.has(number)
    const selected = mode.kind === 'sub' && mode.number === number
    const isKeeper = isOn && keeper === number
    return (
      <button
        key={number}
        type="button"
        disabled={saving}
        onClick={() => tap(number)}
        aria-pressed={selected}
        className={`tournament-pop flex min-h-16 min-w-0 flex-col items-center justify-center rounded-2xl border-[3px] px-1 transition active:scale-95 ${
          selected ? 'border-white bg-amber-300 text-amber-950'
            : isKeeper ? 'border-yellow-300 bg-yellow-300 text-yellow-950'
              : 'border-white bg-white text-[#0b1434]'
        }`}
      >
        <span className="max-w-full truncate text-sm font-black">{nameOf(number)}{isKeeper ? ' · GB' : ''}</span>
        <span className="text-lg font-black tabular-nums leading-tight">{formatPlayingTime(secondsOf(number))}</span>
        {tournamentContext && <span className="text-[10px] font-bold tabular-nums opacity-60">cumul {formatPlayingTime(totalOf(number))}</span>}
      </button>
    )
  }

  return (
    <section aria-label="Terrain et banc" className="flex flex-col gap-3">
      <p role="status" className="rounded-xl bg-[#1b2a5e] px-3 py-2 text-sm font-bold">{hint}</p>
      <button
        type="button"
        disabled={saving}
        onClick={() => setMode(mode.kind === 'keeper' ? { kind: 'idle' } : { kind: 'keeper' })}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-yellow-300/70 text-sm font-black text-yellow-200"
      >
        <Hand aria-hidden="true" className="size-4" />
        {keeper === null ? 'Choisir le gardien' : `Gardien : ${nameOf(keeper)} · changer`}
      </button>
      <div className="grid grid-cols-3 gap-2 rounded-3xl border-2 border-[#3f8f6c] bg-[#14603f] p-3 sm:grid-cols-4">
        {squad.filter((number) => onPitch.has(number)).map(token)}
      </div>
      <div>
        <p className="mb-1.5 text-[11px] font-black tracking-widest text-white/60">BANC</p>
        {bench.length === 0
          ? <p className="text-sm text-white/55">Aucun remplaçant.</p>
          : <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{bench.map(token)}</div>}
      </div>
      {error && <p role="alert" className="rounded-xl border border-rose-300/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-100">{error}</p>}
      {(mode.kind === 'scorer' || mode.kind === 'assist') && (
        <LiveMatchGoalSheet
          title={mode.kind === 'scorer' ? `But à ${mode.minute}′ : qui a marqué ?` : `${nameOf(mode.scorer)} ! Qui a fait la passe ?`}
          skipLabel={mode.kind === 'scorer' ? 'Je ne sais pas' : 'Pas de passe'}
          players={squad
            .filter((number) => onPitch.has(number) && (mode.kind !== 'assist' || number !== mode.scorer))
            .map((number) => ({ number, name: nameOf(number) }))}
          saving={saving}
          onPick={(number) => void (mode.kind === 'scorer' ? goal('for', mode.minute, number) : assist(mode.goalId, mode.scorer, number))}
          onSkip={() => mode.kind === 'scorer' ? void goal('for', mode.minute) : setMode({ kind: 'idle' })}
          onClose={() => setMode({ kind: 'idle' })}
        />
      )}
      {playing && typeof document !== 'undefined' && createPortal(
        <div className="ios-viewport-bottom fixed inset-x-0 bottom-0 z-[95] border-t border-white/10 bg-[#101c41]/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 text-white backdrop-blur-xl">
          <div className="mx-auto flex max-w-md flex-col gap-2">
            {last && (
              <div key={last.id} className="tournament-pop flex items-center gap-2 rounded-xl bg-white py-1 pl-3 pr-1 text-[#0b1434]">
                <span className="min-w-0 flex-1 text-sm font-bold">{last.label}</span>
                <button type="button" disabled={saving} onClick={() => void undo()} className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-[#0b1434] px-3 text-sm font-black text-white">
                  <Undo2 aria-hidden="true" className="size-4" />
                  Annuler
                </button>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setMode({ kind: 'scorer', minute: getLiveMinute(session, now) })}
                className="min-h-14 rounded-xl bg-emerald-400 text-base font-black text-emerald-950"
              >
                + But ESG
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void goal('against', getLiveMinute(session, now))}
                className="min-h-14 rounded-xl border border-rose-300/40 bg-rose-500/20 text-base font-black text-rose-100"
              >
                + Adverse
              </button>
            </div>
          </div>
        </div>,
        document.querySelector('[data-live-console]') ?? document.body,
      )}
    </section>
  )
}

'use client'

import { useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import type { PublicPlayer } from '@/lib/players'
import {
  reassignLiveMatchPlayer,
  swapLiveMatchStarterAndSubstitute,
  type LiveMatchSession,
} from '@/lib/live-match-shared'
import { playerName, type OfficialLineup } from '@/lib/live-match-console-helpers'

/**
 * Corrige pendant le match une inversion titulaire / remplaçant, ou un joueur du direct
 * absent de la feuille officielle, en recalculant toute la chronologie.
 */
export function LiveMatchLineupCorrection({
  session,
  players,
  officialLineup,
  saving,
  onApply,
  onError,
}: {
  session: LiveMatchSession
  players: PublicPlayer[]
  officialLineup: OfficialLineup
  saving: boolean
  /** Vérifie puis enregistre la session corrigée ; lève une erreur si elle est invalide. */
  onApply: (correctedSession: LiveMatchSession) => Promise<void>
  onError: (message: string) => void
}) {
const [open, setOpen] = useState(false)
const [correctionStarterNumber, setCorrectionStarterNumber] = useState('')
const [correctionSubstituteNumber, setCorrectionSubstituteNumber] = useState('')
const [correctionAbsentPlayerNumber, setCorrectionAbsentPlayerNumber] = useState('')
const [correctionOfficialPlayerNumber, setCorrectionOfficialPlayerNumber] = useState('')
  const officialPlayerNumbers = new Set([...officialLineup.starters, ...officialLineup.substitutes])
  const livePlayerNumbers = [...session.starters, ...session.substitutes]
  const absentLivePlayerNumbers = livePlayerNumbers.filter((number) => !officialPlayerNumbers.has(number))
  const likelyOfficialTargets = officialLineup.starters
    .filter((number) => !session.starters.includes(number) || !livePlayerNumbers.includes(number))
const resolvedAbsentPlayerNumber = correctionAbsentPlayerNumber ||
  (absentLivePlayerNumbers.length === 1 ? String(absentLivePlayerNumbers[0]) : '')
const resolvedOfficialPlayerNumber = correctionOfficialPlayerNumber ||
  (likelyOfficialTargets.length === 1 ? String(likelyOfficialTargets[0]) : '')

  const correctStarterSubstituteSwap = async () => {
    if (!correctionStarterNumber || !correctionSubstituteNumber) return
    const starterNumber = Number(correctionStarterNumber)
    const substituteNumber = Number(correctionSubstituteNumber)
    const starterName = playerName(players, starterNumber)
    const substituteName = playerName(players, substituteNumber)
    if (!window.confirm(
      `Permuter ${starterName} et ${substituteName} dans la composition et toutes les actions enregistrées (buts, passes et remplacements) ?`,
    )) return

    try {
      await onApply(swapLiveMatchStarterAndSubstitute(session, starterNumber, substituteNumber))
      setOpen(false)
      setCorrectionStarterNumber('')
      setCorrectionSubstituteNumber('')
    } catch (correctionError) {
      onError(correctionError instanceof Error ? correctionError.message : 'Impossible de corriger la composition.')
    }
  }

  const correctAbsentLivePlayer = async () => {
    if (!resolvedAbsentPlayerNumber || !resolvedOfficialPlayerNumber) return
    const absentPlayerNumber = Number(resolvedAbsentPlayerNumber)
    const officialPlayerNumber = Number(resolvedOfficialPlayerNumber)
    const absentName = playerName(players, absentPlayerNumber)
    const officialName = playerName(players, officialPlayerNumber)
    if (!window.confirm(
      `Retirer ${absentName} de la composition live et lui attribuer les actions et minutes à ${officialName}, conformément à la feuille officielle ?`,
    )) return

    try {
      await onApply(reassignLiveMatchPlayer(
        session,
        absentPlayerNumber,
        officialPlayerNumber,
        officialLineup.starters,
        officialLineup.substitutes,
      ))
      setOpen(false)
      setCorrectionAbsentPlayerNumber('')
      setCorrectionOfficialPlayerNumber('')
    } catch (correctionError) {
      onError(correctionError instanceof Error ? correctionError.message : 'Impossible de réattribuer ce joueur.')
    }
  }

  return (
    <details
      className="mt-3 rounded-xl border border-amber-200/20 bg-white/[0.04] p-3 text-left"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer text-xs font-bold text-amber-100">
        Corriger une inversion titulaire / remplaçant
      </summary>
      <p className="mt-2 text-[11px] leading-relaxed text-white/60">
        Permute les deux joueurs dans la composition et dans toute la chronologie. La correction est acceptée seulement si elle correspond à la feuille officielle.
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="text-xs font-semibold text-white/70">
          Joueur enregistré titulaire
          <select
            value={correctionStarterNumber}
            onChange={(event) => setCorrectionStarterNumber(event.target.value)}
            disabled={saving}
            className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#101c41] px-2 text-sm text-white"
          >
            <option value="">Choisir un joueur</option>
            {session.starters.map((number) => (
              <option key={number} value={number}>{playerName(players, number)}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-white/70">
          Joueur enregistré remplaçant
          <select
            value={correctionSubstituteNumber}
            onChange={(event) => setCorrectionSubstituteNumber(event.target.value)}
            disabled={saving}
            className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#101c41] px-2 text-sm text-white"
          >
            <option value="">Choisir un joueur</option>
            {session.substitutes.map((number) => (
              <option key={number} value={number}>{playerName(players, number)}</option>
            ))}
          </select>
        </label>
      </div>
      <button
        type="button"
        disabled={saving || !correctionStarterNumber || !correctionSubstituteNumber}
        onClick={() => void correctStarterSubstituteSwap().catch(() => undefined)}
        className="mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-amber-300 px-3 text-xs font-black text-blue-950 disabled:opacity-40"
      >
        <ArrowLeftRight aria-hidden="true" className="size-4" />
        Permuter et recalculer
      </button>
      {absentLivePlayerNumbers.length > 0 && (
        <div className="mt-4 rounded-lg border border-rose-300/25 bg-rose-400/5 p-3">
          <p className="text-[11px] font-bold text-rose-100">
            Joueur présent dans le direct mais absent de la feuille officielle
          </p>
          <p className="mt-1 text-[10px] leading-relaxed text-white/60">
            Réattribue ses minutes et ses actions au joueur officiel. La composition corrigée sera reprise de la feuille.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <label className="text-xs font-semibold text-white/70">
              Joueur à retirer du direct
              <select
                value={resolvedAbsentPlayerNumber}
                onChange={(event) => setCorrectionAbsentPlayerNumber(event.target.value)}
                disabled={saving}
                className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#101c41] px-2 text-sm text-white"
              >
                <option value="">Choisir un joueur</option>
                {absentLivePlayerNumbers.map((number) => (
                  <option key={number} value={number}>{playerName(players, number)}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-white/70">
              Joueur titulaire officiel à créditer
              <select
                value={resolvedOfficialPlayerNumber}
                onChange={(event) => setCorrectionOfficialPlayerNumber(event.target.value)}
                disabled={saving}
                className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#101c41] px-2 text-sm text-white"
              >
                <option value="">Choisir le joueur officiel</option>
                {officialLineup.starters.map((number) => (
                  <option key={number} value={number}>{playerName(players, number)} · titulaire</option>
                ))}
              </select>
            </label>
          </div>
          <button
            type="button"
            disabled={saving || !resolvedAbsentPlayerNumber || !resolvedOfficialPlayerNumber}
            onClick={() => void correctAbsentLivePlayer().catch(() => undefined)}
            className="mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-rose-200 px-3 text-xs font-black text-blue-950 disabled:opacity-40"
          >
            Réattribuer et recalculer
          </button>
        </div>
      )}
    </details>
  )
}

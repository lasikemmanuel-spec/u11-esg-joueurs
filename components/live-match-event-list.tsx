'use client'

import { Check, CircleHelp, Pencil, Trash2, X } from 'lucide-react'
import { LiveMatchTimeField } from '@/components/live-match-time-field'
import { LivePlayerPickerField } from '@/components/live-player-picker'
import type { PublicPlayer } from '@/lib/players'
import {
  formatLiveEventTime,
  getLiveMatchFormat,
  getLivePlayersAtEvent,
  type LiveMatchEvent,
  type LiveMatchSession,
} from '@/lib/live-match-shared'

function playerName(players: PublicPlayer[], number: number) {
  const player = players.find((item) => item.number === number)
  return player ? player.firstName : `N° ${number}`
}

export function LiveMatchEventList({
  session,
  players,
  opponent,
  currentMinute,
  saving,
  editingEventId,
  editingEventMinute,
  editingEventScorerNumber,
  editingEventAssistNumber,
  editingSubstitution,
  onEditingSubstitutionChange,
  onEditingMinuteChange,
  onEditingScorerChange,
  onEditingAssistChange,
  onEdit,
  onCancelEdit,
  onSaveMinute,
  onRemove,
}: {
  session: LiveMatchSession
  players: PublicPlayer[]
  opponent: string
  currentMinute: number
  saving: boolean
  editingEventId: string | null
  editingEventMinute: string
  editingEventScorerNumber: string
  editingEventAssistNumber: string
  editingSubstitution: { atSecond: number; playerOut: number; playerIn: number } | null
  onEditingSubstitutionChange: (change: Partial<{ atSecond: number; playerOut: number; playerIn: number }>) => void
  onEditingMinuteChange: (minute: string) => void
  onEditingScorerChange: (number: string) => void
  onEditingAssistChange: (number: string) => void
  onEdit: (event: LiveMatchEvent) => void
  onCancelEdit: () => void
  onSaveMinute: (eventId: string) => void
  onRemove: (eventId: string) => void
}) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.05] p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="font-black">Actions du match</h3>
        <span className="text-xs text-white/55">{session.events.length} action{session.events.length === 1 ? '' : 's'}</span>
      </div>
      {session.events.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-white/55"><CircleHelp aria-hidden="true" className="size-4" />Les buts et changements apparaîtront ici.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {[...session.events].reverse().map((event) => {
            const eligibleNumbers = event.kind === 'goal' && event.side === 'for'
              ? [...getLivePlayersAtEvent(session, event.id)]
              : []
            const eligibleSet = new Set(eligibleNumbers)
            const eligibleOptions = [
              ...players
                .filter((player) => eligibleSet.has(player.number))
                .map((player) => ({
                  value: String(player.number),
                  label: player.firstName,
                  secondary: player.position,
                })),
              ...eligibleNumbers
                .filter((number) => !players.some((player) => player.number === number))
                .map((number) => ({
                  value: String(number),
                  label: `N° ${number}`,
                })),
            ]
            const assistOptions = eligibleOptions.filter((option) => option.value !== editingEventScorerNumber)
            return (
            <li key={event.id} className="rounded-xl bg-white/[0.06] px-3 py-2">
              <div className="flex items-center gap-3">
                {editingEventId === event.id && event.kind === 'goal' ? (
                  <label className="flex shrink-0 items-center gap-1 text-xs font-bold text-white/70">
                    Min
                    <input
                      type="number"
                      min={1}
                      max={currentMinute}
                      value={editingEventMinute}
                      onChange={(inputEvent) => onEditingMinuteChange(inputEvent.target.value)}
                      aria-label="Minute de l’action"
                      className="h-9 w-16 rounded-lg border border-white/15 bg-[#101c41] px-2 text-center text-sm text-white"
                    />
                  </label>
                ) : (
                  <span className="shrink-0 rounded-lg bg-white/10 px-2 py-1 text-xs font-black text-amber-200">{formatLiveEventTime(event, getLiveMatchFormat(session))}</span>
                )}
                <p className="min-w-0 flex-1 text-sm font-semibold">
                  {event.kind === 'goal'
                    ? event.side === 'against'
                      ? `But adverse · ${opponent || 'Adversaire'}`
                      : `But ${event.scorerNumber ? playerName(players, event.scorerNumber) : 'ESG'}${event.assistNumber ? ` · passe ${playerName(players, event.assistNumber)}` : ''}`
                    : `${playerName(players, event.playerOut)} sort · ${playerName(players, event.playerIn)} entre`}
                </p>
                {!session.completed && (editingEventId === event.id ? (
                  <>
                    <button type="button" disabled={saving} onClick={() => onSaveMinute(event.id)} aria-label="Enregistrer la modification" className="flex size-9 shrink-0 items-center justify-center rounded-lg text-emerald-200 hover:bg-emerald-400/15 disabled:opacity-30">
                      <Check aria-hidden="true" className="size-4" />
                    </button>
                    <button type="button" disabled={saving} onClick={onCancelEdit} aria-label="Annuler la modification" className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/55 hover:bg-white/10 disabled:opacity-30">
                      <X aria-hidden="true" className="size-4" />
                    </button>
                  </>
                ) : (
                  <button type="button" disabled={saving || editingEventId !== null} onClick={() => onEdit(event)} aria-label={`Modifier l’action à ${formatLiveEventTime(event, getLiveMatchFormat(session))}`} className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/55 hover:bg-white/10 disabled:opacity-30">
                    <Pencil aria-hidden="true" className="size-4" />
                  </button>
                ))}
                <button type="button" disabled={saving || session.completed} onClick={() => onRemove(event.id)} aria-label="Annuler cette action" className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/55 hover:bg-rose-400/15 hover:text-rose-200 disabled:opacity-30">
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              </div>
              {editingEventId === event.id && event.kind === 'substitution' && editingSubstitution && (() => {
                const before = getLivePlayersAtEvent(session, event.id)
                const squad = [...session.starters, ...session.substitutes]
                const fields = [
                  { key: 'playerOut' as const, label: 'Sortant', numbers: squad.filter((number) => before.has(number)) },
                  { key: 'playerIn' as const, label: 'Entrant', numbers: squad.filter((number) => !before.has(number)) },
                ]
                return (
                  <div className="mt-3 grid gap-2">
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-white/70">
                      Chrono du changement
                      <LiveMatchTimeField
                        label="Chrono du changement"
                        value={editingSubstitution.atSecond}
                        disabled={saving}
                        onChange={(atSecond) => onEditingSubstitutionChange({ atSecond })}
                      />
                    </div>
                    {fields.map((field) => (
                      <label key={field.key} className="flex items-center justify-between gap-2 text-xs font-bold text-white/70">
                        {field.label}
                        <select
                          value={editingSubstitution[field.key]}
                          disabled={saving}
                          onChange={(change) => onEditingSubstitutionChange({ [field.key]: Number(change.target.value) })}
                          className="h-11 min-w-40 rounded-lg border border-white/15 bg-[#09142f] px-2 text-base text-white"
                        >
                          {field.numbers.map((number) => <option key={number} value={number}>{playerName(players, number)}</option>)}
                        </select>
                      </label>
                    ))}
                  </div>
                )
              })()}
              {editingEventId === event.id && event.kind === 'goal' && event.side === 'for' && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <LivePlayerPickerField
                    label="Buteur ESG"
                    dialogTitle="Modifier le buteur"
                    dialogSubtitle={`${eligibleOptions.length} joueur${eligibleOptions.length > 1 ? 's' : ''} sur le terrain`}
                    emptyLabel="Non renseigné"
                    value={editingEventScorerNumber}
                    options={eligibleOptions}
                    disabled={saving}
                    onChange={onEditingScorerChange}
                  />
                  <LivePlayerPickerField
                    label="Passeur"
                    dialogTitle="Modifier le passeur"
                    dialogSubtitle={`${assistOptions.length} joueur${assistOptions.length > 1 ? 's' : ''} sur le terrain`}
                    emptyLabel="Sans passe décisive"
                    value={editingEventAssistNumber}
                    options={assistOptions}
                    disabled={saving}
                    onChange={onEditingAssistChange}
                  />
                </div>
              )}
            </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

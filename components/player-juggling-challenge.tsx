'use client'

import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, LoaderCircle, Medal, Save, Target } from 'lucide-react'
import { challengeSeasonSessions, challengeSeasonStartYear, challengeSessionsForStyle, challengeTargetForStyle, JUGGLING_STYLES, type JugglingStyle, type PlayerJugglingSession } from '@/lib/player-juggling-challenge-shared'

function today() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return `${value('year')}-${value('month')}-${value('day')}`
}

export function PlayerJugglingChallenge({ playerNumber, canManage }: { playerNumber: number; canManage: boolean }) {
  const [sessions, setSessions] = useState<PlayerJugglingSession[]>([])
  const [enabled, setEnabled] = useState(false)
  const [canManageChallenge, setCanManageChallenge] = useState(canManage)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [date, setDate] = useState(today)
  const [target, setTarget] = useState('20')
  const [jugglingStyle, setJugglingStyle] = useState<JugglingStyle | ''>('')
  const [attempts, setAttempts] = useState(['', '', ''])
  const [note, setNote] = useState('')

  useEffect(() => {
    let active = true
    fetch(`/api/educators/player-challenges?playerNumber=${playerNumber}`, { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? 'Chargement impossible.')
        if (active) {
          const loadedSessions = Array.isArray(data.sessions) ? data.sessions as PlayerJugglingSession[] : []
          setSessions(loadedSessions)
          setEnabled(data.enabled !== false)
          setCanManageChallenge(canManage || Boolean(data.canManage))
        }
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Chargement impossible.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [canManage, playerNumber])

  const startYear = challengeSeasonStartYear(today())
  const seasonSessions = useMemo(() => challengeSeasonSessions(sessions, today()), [sessions])
  const challengeSessions = challengeSessionsForStyle(seasonSessions, jugglingStyle)
  const record = challengeSessions.reduce((best, session) => Math.max(best, session.sessionBest), 0)
  const baseline = challengeSessions.length ? challengeSessions[0].sessionBest : 0
  const progressTarget = challengeSessions.at(-1)?.target ?? (Number(target) >= 1 ? Number(target) : 20)
  const progress = Math.min(100, Math.round(record / progressTarget * 100))

  async function save() {
    setError(''); setSuccess('')
    const parsedAttempts = attempts.filter((value) => value.trim() !== '').map(Number)
    if (!jugglingStyle || !parsedAttempts.length || parsedAttempts.some((value) => !Number.isSafeInteger(value) || value < 0 || value > 1000) || !Number.isSafeInteger(Number(target)) || Number(target) < 1 || Number(target) > 1000) {
      setError('Choisis un type de jonglage, puis saisis au moins un essai et un objectif entre 1 et 1000.'); return
    }
    setSaving(true)
    try {
      const response = await fetch('/api/educators/player-challenges', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ playerNumber, date, target: Number(target), jugglingStyle, attempts: parsedAttempts, note }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Enregistrement impossible.')
      setSessions((current) => [...current, data.session].sort((a, b) => a.date.localeCompare(b.date)))
      setAttempts(['', '', '']); setNote(''); setSuccess('Séance ajoutée au suivi annuel.')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Enregistrement impossible.') }
    finally { setSaving(false) }
  }

  return (
    <section className="rounded-2xl border border-amber-400/40 bg-gradient-to-br from-[#172554]/5 to-amber-400/10 p-4 dark:from-blue-950/50 dark:to-amber-950/20" aria-labelledby={`juggling-title-${playerNumber}`}>
      <div className="flex items-center gap-2 text-[#172554] dark:text-amber-200">
        <span aria-hidden="true" className="text-xl" role="img">⚽</span>
        <h3 id={`juggling-title-${playerNumber}`} className="font-black">Défi foot · Saison {startYear}–{startYear + 1}</h3>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-white/70 p-2 dark:bg-white/5"><p className="text-xs text-muted-foreground">Premier score</p><strong>{loading ? '…' : baseline}</strong></div>
        <div className="rounded-xl bg-white/70 p-2 dark:bg-white/5"><p className="text-xs text-muted-foreground">Record</p><strong className="text-emerald-600">{loading ? '…' : record}</strong></div>
        <div className="rounded-xl bg-white/70 p-2 dark:bg-white/5"><p className="text-xs text-muted-foreground">Séances</p><strong>{loading ? '…' : challengeSessions.length}</strong></div>
      </div>
      <div className="mt-3" aria-label={`Progression vers l’objectif${jugglingStyle ? ` · ${jugglingStyle}` : ''} : ${progress}%`}><div className="mb-1 flex justify-between gap-2 text-xs"><span>Progression{jugglingStyle ? ` · ${jugglingStyle}` : ' vers l’objectif'}</span><span>{record} / {progressTarget} jongles</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10"><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} /></div></div>
      {challengeSessions.length > 0 && <ol className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label={`Historique des séances${jugglingStyle ? ` · ${jugglingStyle}` : ''}`}>{challengeSessions.map((session, index) => <li key={`${session.date}-${index}`} className="min-w-24 rounded-xl border border-slate-200 bg-white/60 px-3 py-2 text-center text-xs dark:border-white/10 dark:bg-white/5"><span className="block text-muted-foreground">{new Date(`${session.date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span><strong className="block text-base">{session.sessionBest} jongles</strong>{session.jugglingStyle && !jugglingStyle && <span className="mt-1 block text-[10px] font-semibold text-amber-700 dark:text-amber-300">{session.jugglingStyle}</span>}</li>)}</ol>}
      {canManageChallenge && <div className="mt-4 border-t border-slate-200 pt-3 dark:border-white/10">
        {!enabled && <p className="mb-2 text-sm text-amber-700 dark:text-amber-300">La saisie n’est pas disponible.</p>}
        <label className="block text-xs font-semibold">
          Type de jonglage
          <select
            value={jugglingStyle}
            onChange={(event) => {
              const style = JUGGLING_STYLES.find((option) => option === event.target.value) ?? ''
              setJugglingStyle(style)
              if (style) setTarget(String(challengeTargetForStyle(seasonSessions, style)))
              else setTarget('20')
            }}
            disabled={!enabled || saving}
            required
            className="mt-1 box-border w-full rounded-lg border bg-background px-3 py-2.5 text-sm"
          >
            <option value="">Choisir un type</option>
            {JUGGLING_STYLES.map((style) => <option key={style} value={style}>{style}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap items-end gap-3">
          <label className="w-36 max-w-full shrink-0 text-xs font-semibold sm:w-40">
            <span className="mb-1 flex items-center gap-1"><CalendarDays aria-hidden="true" className="size-3.5 text-amber-600" />Date</span>
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} disabled={!enabled || saving} className="box-border w-full min-w-0 max-w-full rounded-lg border bg-background px-1.5 py-2 text-xs" />
          </label>
          <label className="w-20 max-w-full shrink-0 text-xs font-semibold sm:w-24">
            <span className="mb-1 flex items-center gap-1"><Target aria-hidden="true" className="size-3.5 text-amber-600" />Objectif{jugglingStyle ? ` · ${jugglingStyle}` : ''}</span>
            <input type="number" min="1" max="1000" value={target} onChange={(event) => setTarget(event.target.value)} disabled={!enabled || saving} className="box-border w-full min-w-0 max-w-full rounded-lg border bg-background px-1.5 py-2 text-sm" />
          </label>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {attempts.map((attempt, index) => (
            <label key={index} className="min-w-0 text-xs font-semibold">
              Essai {index + 1}
              <input
                type="number"
                min="0"
                max="1000"
                value={attempt}
                onChange={(event) => setAttempts((current) => current.map((value, item) => item === index ? event.target.value : value))}
                disabled={!enabled || saving}
                placeholder="jongles"
                className="mt-1 box-border w-full min-w-0 max-w-full rounded-lg border bg-background px-1 py-2 text-sm"
              />
            </label>
          ))}
        </div>
        <label className="mt-2 block text-xs font-semibold">Note (facultatif)<input value={note} maxLength={180} onChange={(event) => setNote(event.target.value)} disabled={!enabled || saving} placeholder="Ajouter un commentaire" className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm" /></label>
        <button type="button" onClick={save} disabled={!enabled || saving} className="mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#172554] px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50 dark:bg-amber-400 dark:text-[#172554]">{saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}Enregistrer l’essai</button>
      </div>}
      {error && <p role="alert" className="mt-2 text-sm font-medium text-red-600">{error}</p>}
      {success && <p role="status" className="mt-2 flex items-center gap-1 text-sm font-medium text-emerald-700"><Medal aria-hidden="true" className="size-4" />{success}</p>}
    </section>
  )
}

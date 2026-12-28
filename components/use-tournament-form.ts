'use client'

import { useState, type FormEvent } from 'react'
import { postJson } from '@/components/use-tournaments'
import type { Convocation } from '@/lib/convocations'
import {
  displayDate,
  findCalledPlayers,
  findFirstMatch,
  teamLabel,
  todayKey,
  type TournamentItem,
  type TournamentTeam,
} from '@/lib/tournament-display'

type Surface = TournamentItem['surface']

/**
 * Formulaire de création ou de modification d'un tournoi. À la création, il peut aussi
 * ajouter le tournoi à l'agenda ; en modification, il change l'heure du premier match.
 */
export function useTournamentForm({
  formOpen,
  setFormOpen,
  tournaments,
  convocations,
  setSaving,
  setError,
  reload,
  onCreated,
}: {
  formOpen: boolean
  setFormOpen: (open: boolean) => void
  tournaments: TournamentItem[]
  convocations: Convocation[]
  setSaving: (saving: boolean) => void
  setError: (error: string) => void
  reload: () => Promise<void>
  onCreated: (tournamentId: string) => void
}) {
  const [editingTournamentId, setEditingTournamentId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [surface, setSurface] = useState<Surface>('indoor')
  const [team, setTeam] = useState<TournamentTeam>('E1')
  const [startDate, setStartDate] = useState(() => todayKey())
  const [endDate, setEndDate] = useState(() => todayKey())
  const [periods, setPeriods] = useState<1 | 2 | 3>(1)
  const [minutesPerPeriod, setMinutesPerPeriod] = useState('10')
  const [convokedPlayers, setConvokedPlayers] = useState<number[]>([])
  const [finalRanking, setFinalRanking] = useState('')
  const [addToAgenda, setAddToAgenda] = useState(true)
  const [meetingTime, setMeetingTime] = useState('08:30')
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('17:00')
  const [firstMatchId, setFirstMatchId] = useState('')
  const [firstMatchTime, setFirstMatchTime] = useState('')

  const isEditing = editingTournamentId !== null

  /** Remet les champs à zéro. Les horaires de l'agenda ne sont remis à leur valeur par défaut qu'à l'ouverture d'une création. */
  const clearFields = () => {
    setEditingTournamentId(null)
    setName('')
    setAddress('')
    setCity('')
    setSurface('indoor')
    setTeam('E1')
    const today = todayKey()
    setStartDate(today)
    setEndDate(today)
    setPeriods(1)
    setMinutesPerPeriod('10')
    setConvokedPlayers([])
    setFinalRanking('')
    setAddToAgenda(true)
    setFirstMatchId('')
    setFirstMatchTime('')
  }

  const close = () => {
    clearFields()
    setFormOpen(false)
  }

  const startCreate = () => {
    clearFields()
    setMeetingTime('08:30')
    setStartTime('09:00')
    setEndTime('17:00')
    setFormOpen(true)
  }

  /** Ouvre la création, ou referme le formulaire s'il est déjà ouvert en création. */
  const toggleCreate = () => {
    if (formOpen && !isEditing) setFormOpen(false)
    else startCreate()
  }

  const startEdit = (tournament: TournamentItem) => {
    setEditingTournamentId(tournament.id)
    setName(tournament.name)
    setAddress(tournament.address)
    setCity(tournament.city)
    setSurface(tournament.surface)
    setTeam(tournament.team)
    setStartDate(tournament.startDate)
    setEndDate(tournament.endDate)
    setPeriods(tournament.periods)
    setMinutesPerPeriod(String(tournament.minutesPerPeriod))
    setConvokedPlayers(tournament.convokedPlayers)
    setFinalRanking(tournament.finalRanking)
    setAddToAgenda(false)
    setMeetingTime(tournament.meetingTime ?? '')
    setStartTime(tournament.startTime ?? '')
    setEndTime(tournament.endTime ?? '')
    const firstMatch = findFirstMatch(tournament.matches)
    setFirstMatchId(firstMatch?.id ?? '')
    setFirstMatchTime(firstMatch?.kickoffTime ?? '')
    setFormOpen(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /** En création, la salle propose 1 × 10 min et l'extérieur 2 × 15 min. */
  const changeSurface = (next: Surface) => {
    setSurface(next)
    if (!isEditing) {
      setPeriods(next === 'indoor' ? 1 : 2)
      setMinutesPerPeriod(next === 'indoor' ? '10' : '15')
    }
  }

  const changeStartDate = (nextStart: string) => {
    setStartDate(nextStart)
    if (endDate < nextStart) setEndDate(nextStart)
  }

  const toggleConvokedPlayer = (number: number) => {
    setConvokedPlayers((current) =>
      current.includes(number) ? current.filter((item) => item !== number) : [...current, number],
    )
  }

  const importConvocationsForDate = () => {
    const calledNumbers = findCalledPlayers(convocations, { startDate, endDate, team })
    if (calledNumbers.length === 0) {
      setError(`Aucune convocation trouvée dans le calendrier pour ${teamLabel(team)} entre le ${displayDate(startDate)} et le ${displayDate(endDate)}.`)
      return
    }
    setError('')
    setConvokedPlayers((current) => [...new Set([...current, ...calledNumbers])])
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const location = [address.trim(), city.trim()].filter(Boolean).join(', ')
    if (!isEditing && addToAgenda && (!city.trim() || (startDate === endDate && endTime <= startTime))) {
      setError(
        !city.trim()
          ? 'Indique la ville du tournoi pour l’ajouter au planning.'
          : 'L’heure de fin doit être après l’heure de début pour un tournoi sur une seule journée.',
      )
      return
    }

    setSaving(true)
    setError('')
    try {
      const result = await postJson<{ error?: string; tournament?: { id: string } }>('/api/educators/tournaments', {
        action: isEditing ? 'update' : 'create',
        ...(isEditing ? { tournamentId: editingTournamentId } : {}),
        name: name.trim(),
        address: address.trim(),
        city: city.trim(),
        surface,
        team,
        startDate,
        endDate,
        periods,
        minutesPerPeriod: Number(minutesPerPeriod),
        convokedPlayers,
        finalRanking: finalRanking.trim(),
        meetingTime: isEditing || addToAgenda ? meetingTime : '',
        ...(isEditing
          ? {
              firstMatchId,
              firstMatchTime,
              agendaEventId: tournaments.find((item) => item.id === editingTournamentId)?.agendaEventId ?? '',
            }
          : {}),
      }, 'Impossible d’enregistrer le tournoi.')
      if (!result.tournament) throw new Error(result.error ?? 'Impossible d’enregistrer le tournoi.')

      if (!isEditing && addToAgenda) {
        const agendaResponse = await fetch('/api/team-planning', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: {
              date: startDate,
              endDate,
              type: 'tournament',
              tournamentFormat: surface === 'indoor' ? 'futsal' : 'football8',
              team,
              title: name.trim(),
              meetingTime,
              startTime,
              endTime,
              location: location.trim(),
              notes: `${periods} période(s) de ${minutesPerPeriod} min · ${surface === 'indoor' ? '5 joueurs sur le terrain' : '8 joueurs sur le terrain'}`,
              status: 'confirmed',
            },
          }),
        })
        const agendaResult = (await agendaResponse.json()) as { error?: string }
        if (!agendaResponse.ok) {
          throw new Error(
            `Tournoi créé, mais l’ajout au planning a échoué : ${agendaResult.error ?? 'vérifie les horaires et le lieu dans l’onglet Planning.'}`,
          )
        }
      }

      close()
      if (!isEditing) onCreated(result.tournament.id)
      await reload()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Impossible d’enregistrer le tournoi.')
    } finally {
      setSaving(false)
    }
  }

  return {
    formOpen,
    editingTournamentId,
    isEditing,
    name, setName,
    address, setAddress,
    city, setCity,
    surface, changeSurface,
    team, setTeam,
    startDate, changeStartDate,
    endDate, setEndDate,
    periods, setPeriods,
    minutesPerPeriod, setMinutesPerPeriod,
    convokedPlayers, setConvokedPlayers, toggleConvokedPlayer,
    finalRanking, setFinalRanking,
    addToAgenda, setAddToAgenda,
    meetingTime, setMeetingTime,
    startTime, setStartTime,
    endTime, setEndTime,
    firstMatchId,
    firstMatchTime, setFirstMatchTime,
    close,
    toggleCreate,
    startEdit,
    importConvocationsForDate,
    submit,
  }
}

export type TournamentForm = ReturnType<typeof useTournamentForm>

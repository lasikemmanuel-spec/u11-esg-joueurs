export const JUGGLING_STYLES = ['Pied droit', 'Pied gauche', 'Libre', 'Tête'] as const
export type JugglingStyle = typeof JUGGLING_STYLES[number]

export type PlayerJugglingSession = {
  date: string
  playerNumber: number
  playerName: string
  attempts: number[]
  sessionBest: number
  target: number
  jugglingStyle: JugglingStyle | null
  note: string
  recordedBy: string
}

export function challengeSeasonStartYear(date: string) {
  const year = Number(date.slice(0, 4))
  const month = Number(date.slice(5, 7))
  return Number.isSafeInteger(year) && Number.isSafeInteger(month) && month >= 7 ? year : year - 1
}

export function challengeSeasonSessions(sessions: PlayerJugglingSession[], date: string) {
  const startYear = challengeSeasonStartYear(date)
  return sessions
    .filter((session) => challengeSeasonStartYear(session.date) === startYear)
    .sort((left, right) => left.date.localeCompare(right.date))
}

export function challengeSessionsForStyle(sessions: PlayerJugglingSession[], style: JugglingStyle | '') {
  return style ? sessions.filter((session) => session.jugglingStyle === style) : sessions
}

export function challengeTargetForStyle(sessions: PlayerJugglingSession[], style: JugglingStyle) {
  return challengeSessionsForStyle(sessions, style).at(-1)?.target ?? 20
}

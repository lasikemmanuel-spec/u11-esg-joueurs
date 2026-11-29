export type PlayerJugglingSession = {
  date: string
  playerNumber: number
  playerName: string
  attempts: number[]
  sessionBest: number
  target: number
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

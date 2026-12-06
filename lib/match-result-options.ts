export const MATCH_RESULT_LABELS = {
  win: 'Match gagné',
  forfeitWin: 'Match gagné par forfait',
  draw: 'Match nul',
  loss: 'Match perdu',
  cancelled: 'Annulé',
  training: 'Entraînement',
} as const

export const MATCH_RESULT_STATUSES = [
  MATCH_RESULT_LABELS.win,
  MATCH_RESULT_LABELS.forfeitWin,
  MATCH_RESULT_LABELS.draw,
  MATCH_RESULT_LABELS.loss,
  MATCH_RESULT_LABELS.cancelled,
  MATCH_RESULT_LABELS.training,
] as const

export type MatchResultStatus = (typeof MATCH_RESULT_STATUSES)[number]

export function normalizeMatchResultLabel(value: string): MatchResultStatus | null {
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('fr-FR')

  switch (normalized) {
    case 'gagne':
    case 'match gagne':
      return MATCH_RESULT_LABELS.win
    case 'gagne par forfait':
    case 'match gagne par forfait':
      return MATCH_RESULT_LABELS.forfeitWin
    case 'nul':
    case 'match nul':
      return MATCH_RESULT_LABELS.draw
    case 'perdu':
    case 'match perdu':
      return MATCH_RESULT_LABELS.loss
    case 'annule':
      return MATCH_RESULT_LABELS.cancelled
    case 'entrainement':
      return MATCH_RESULT_LABELS.training
    default:
      return null
  }
}

export function isForfeitMatchResultLabel(value: string) {
  return normalizeMatchResultLabel(value) === MATCH_RESULT_LABELS.forfeitWin
}

export const MATCH_RESULT_STATUSES = ['Gagné', 'Gagné par forfait', 'Nul', 'Perdu', 'Annulé'] as const

export type MatchResultStatus = (typeof MATCH_RESULT_STATUSES)[number]

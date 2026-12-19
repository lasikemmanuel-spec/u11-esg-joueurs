import type { MatchStatus } from '@/lib/convocations'

// Dans l’onglet des convocations, un joueur resté « Convoqué » après le match était là :
// seuls les absents sont passés en « Convoqué absent ». La ligne « Nb présents » de la
// feuille n’est pas fiable (elle compte aussi les « Convoqué absent ») : on compte joueur par joueur.
const ATTENDED_MATCH_STATUSES = new Set<MatchStatus>(['called', 'present'])

export function isAttendedMatchStatus(status: MatchStatus) {
  return ATTENDED_MATCH_STATUSES.has(status)
}

export type TabKey = 'roster' | 'educator' | 'stats' | 'matches' | 'planning' | 'whatsapp' | 'tournaments'

export type DashboardTab = { key: TabKey; label: string }

/** Onglets réservés aux éducateurs et aux admins. */
const MANAGER_TABS: TabKey[] = ['tournaments', 'educator', 'whatsapp']

/** Onglets toujours visibles dans la barre du bas sur mobile ; les autres passent dans « Plus ». */
export const MOBILE_MAIN_TABS: TabKey[] = ['matches', 'planning', 'roster']

/** Onglets de l'application, dans l'ordre d'affichage ; un lecteur ne voit pas ceux de gestion. */
export function buildDashboardTabs(canManage: boolean): DashboardTab[] {
  return [
    { key: 'matches' as const, label: 'Matchs' },
    { key: 'planning' as const, label: 'Planning' },
    { key: 'roster' as const, label: 'Fiches joueurs' },
    { key: 'stats' as const, label: 'Statistiques U11' },
    { key: 'tournaments' as const, label: 'Tournois' },
    { key: 'educator' as const, label: 'Annuaire' },
    { key: 'whatsapp' as const, label: 'Messages WhatsApp' },
  ].filter((tab) => canManage || !MANAGER_TABS.includes(tab.key))
}

/** Onglets du menu « Plus » sur mobile. */
export function buildMoreMenuTabs(tabs: DashboardTab[]) {
  return tabs.filter((tab) => !MOBILE_MAIN_TABS.includes(tab.key))
}

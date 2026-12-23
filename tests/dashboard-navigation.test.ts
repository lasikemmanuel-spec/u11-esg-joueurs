import { describe, expect, it } from 'vitest'
import { buildDashboardTabs, buildMoreMenuTabs } from '@/lib/dashboard-navigation'

describe('onglets de l’application', () => {
  it('montre tous les onglets à un éducateur, dans l’ordre', () => {
    expect(buildDashboardTabs(true).map((tab) => tab.label)).toEqual([
      'Matchs',
      'Planning',
      'Fiches joueurs',
      'Statistiques U11',
      'Tournois',
      'Annuaire',
      'Messages WhatsApp',
    ])
  })

  it('cache tournois, annuaire et WhatsApp à un lecteur', () => {
    expect(buildDashboardTabs(false).map((tab) => tab.key)).toEqual(['matches', 'planning', 'roster', 'stats'])
  })

  it('range dans « Plus » les onglets absents de la barre mobile', () => {
    expect(buildMoreMenuTabs(buildDashboardTabs(true)).map((tab) => tab.key)).toEqual(['stats', 'tournaments', 'educator', 'whatsapp'])
    expect(buildMoreMenuTabs(buildDashboardTabs(false)).map((tab) => tab.key)).toEqual(['stats'])
  })
})

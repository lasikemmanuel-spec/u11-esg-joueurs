import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { revalidateTag } = vi.hoisted(() => ({ revalidateTag: vi.fn() }))
vi.mock('next/cache', () => ({ revalidateTag }))

import {
  clearAuthenticatedSheetValues,
  sheetCacheTags,
  sheetTitleFromRange,
  updateAuthenticatedSheetValues,
} from '@/lib/google-sheets'

describe('sheetTitleFromRange', () => {
  it('lit un onglet entre apostrophes, échappées ou non', () => {
    expect(sheetTitleFromRange("'📅 Présences Entraînement'!A2:Z")).toBe('📅 Présences Entraînement')
    expect(sheetTitleFromRange("'L''onglet'!B3")).toBe("L'onglet")
    expect(sheetTitleFromRange("'Comptes éducateurs'")).toBe('Comptes éducateurs')
  })

  it('lit un onglet sans apostrophes', () => {
    expect(sheetTitleFromRange('Planning!A1:C4')).toBe('Planning')
  })

  it('renvoie null quand l’onglet est introuvable', () => {
    expect(sheetTitleFromRange('A1:B2')).toBeNull()
    expect(sheetTitleFromRange("'non fermé!A1")).toBeNull()
  })
})

describe('sheetCacheTags', () => {
  it('garde l’étiquette globale pour le bouton Actualiser', () => {
    expect(sheetCacheTags('📊 Stats Générales')[0]).toBe('google-sheet')
    expect(sheetCacheTags('Comptes éducateurs')[0]).toBe('google-sheet')
  })

  it('regroupe les données sportives, dont les stats calculées par formules', () => {
    const stats = sheetCacheTags('📊 Stats Générales')[1]
    expect(sheetCacheTags('📅 Présences Entraînement')[1]).toBe(stats)
    expect(sheetCacheTags('📣 Convocations Matchs')[1]).toBe(stats)
    expect(sheetCacheTags('⚽ Matchs en direct')[1]).toBe(stats)
    expect(sheetCacheTags(null)[1]).toBe(stats)
  })

  it('isole les onglets administratifs, accents et émojis compris', () => {
    const accounts = sheetCacheTags('Comptes éducateurs')[1]
    expect(accounts).toBe('google-sheet:comptes')
    expect(sheetCacheTags('🔒 Comptes educateurs')[1]).toBe(accounts)
    expect(sheetCacheTags('Journal modifications')[1]).toBe('google-sheet:journal')
    expect(sheetCacheTags('⚽ Réglages Match Direct')[1]).toBe('google-sheet:reglages-match')
  })

  it('n’utilise que des étiquettes ASCII', () => {
    for (const title of ['📊 Stats Générales', 'Comptes éducateurs', 'Téléphones éducateurs', null]) {
      for (const tag of sheetCacheTags(title)) expect(tag).toMatch(/^[\x20-\x7e]+$/)
    }
  })
})

describe('invalidation après écriture', () => {
  beforeEach(() => {
    revalidateTag.mockClear()
    vi.stubEnv('GOOGLE_SERVICE_ACCOUNT_EMAIL', '')
    vi.stubEnv('GOOGLE_PRIVATE_KEY', '')
    vi.stubEnv('GOOGLE_CLIENT_ID', 'client')
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'secret')
    vi.stubEnv('GOOGLE_REFRESH_TOKEN', 'refresh')
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (
      url.startsWith('https://oauth2.googleapis.com/token')
        ? Response.json({ access_token: 'token', expires_in: 3600 })
        : Response.json({})
    )))
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('n’invalide que le groupe de l’onglet modifié', async () => {
    await updateAuthenticatedSheetValues([
      { range: "'📅 Présences Entraînement'!A2", values: [['x']] },
      { range: "'📣 Convocations Matchs'!B2", values: [['y']] },
    ])
    expect(revalidateTag).toHaveBeenCalledTimes(1)
    expect(revalidateTag).toHaveBeenCalledWith('google-sheet:donnees-sportives', { expire: 0 })
  })

  it('n’invalide pas les comptes lors d’une écriture du journal', async () => {
    await updateAuthenticatedSheetValues([{ range: "'Journal modifications'!A10", values: [['x']] }])
    expect(revalidateTag).toHaveBeenCalledWith('google-sheet:journal', { expire: 0 })
    expect(revalidateTag).not.toHaveBeenCalledWith('google-sheet:comptes', expect.anything())
    expect(revalidateTag).not.toHaveBeenCalledWith('google-sheet:donnees-sportives', expect.anything())
  })

  it('invalide tout le cache quand l’onglet effacé est inconnu', async () => {
    await clearAuthenticatedSheetValues('A1:B2')
    expect(revalidateTag).toHaveBeenCalledWith('google-sheet', { expire: 0 })
  })

  it('n’invalide rien si l’écriture échoue', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (
      url.startsWith('https://oauth2.googleapis.com/token')
        ? Response.json({ access_token: 'token', expires_in: 3600 })
        : new Response('erreur', { status: 500 })
    )))
    await expect(updateAuthenticatedSheetValues([{ range: "'Planning'!A1", values: [['x']] }])).rejects.toThrow()
    expect(revalidateTag).not.toHaveBeenCalled()
  })
})

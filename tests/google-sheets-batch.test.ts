import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }))

import { getAuthenticatedSheetRows, getSheetRows, withSheetReadBatching } from '@/lib/google-sheets'

const TITLES = ['📊 Stats Générales', '📣 Convocations Matchs', 'E1 Résultats', 'Absent']
const valuesFor = (title: string) => [[`contenu ${title}`]]

type FetchCall = { url: string; init: RequestInit & { next?: { revalidate?: number; tags?: string[] } } }
let calls: FetchCall[]
let failBatch: boolean

function rangeTitle(encodedRange: string) {
  return decodeURIComponent(encodedRange).replace(/^'|'$/g, '').replace(/''/g, "'")
}

beforeEach(() => {
  calls = []
  failBatch = false
  vi.stubEnv('GOOGLE_SERVICE_ACCOUNT_EMAIL', '')
  vi.stubEnv('GOOGLE_PRIVATE_KEY', '')
  vi.stubEnv('GOOGLE_CLIENT_ID', 'client')
  vi.stubEnv('GOOGLE_CLIENT_SECRET', 'secret')
  vi.stubEnv('GOOGLE_REFRESH_TOKEN', 'refresh')
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: FetchCall['init'] = {}) => {
    if (url.startsWith('https://oauth2.googleapis.com/token')) {
      return Response.json({ access_token: 'token', expires_in: 3600 })
    }
    calls.push({ url, init })
    if (url.includes('?fields=')) {
      return Response.json({ sheets: TITLES.map((title) => ({ properties: { title } })) })
    }
    if (url.includes('/values:batchGet?')) {
      const titles = new URL(url).searchParams.getAll('ranges').map((range) => range.replace(/^'|'$/g, '').replace(/''/g, "'"))
      if (failBatch || titles.includes('Absent')) return new Response('plage invalide', { status: 400 })
      return Response.json({ valueRanges: titles.map((title) => ({ values: valuesFor(title) })) })
    }
    const title = rangeTitle(url.split('/values/')[1].split('?')[0])
    if (title === 'Absent') return new Response('introuvable', { status: 400 })
    return Response.json({ values: valuesFor(title) })
  }))
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const dataCalls = () => calls.filter((call) => call.url.includes('/values'))

describe('withSheetReadBatching', () => {
  it('regroupe les lectures simultanées en un seul appel batchGet', async () => {
    const [stats, convocations, results] = await withSheetReadBatching(() => Promise.all([
      getSheetRows('📊 Stats Générales'),
      getSheetRows('📣 Convocations Matchs'),
      getAuthenticatedSheetRows('E1 Résultats', { cacheForSeconds: 30 }),
    ]))

    expect(dataCalls()).toHaveLength(1)
    expect(dataCalls()[0].url).toContain('/values:batchGet?')
    expect(stats[0][0]).toBe('contenu 📊 Stats Générales')
    expect(convocations[0][0]).toBe('contenu 📣 Convocations Matchs')
    expect(results).toMatchObject({ sheetTitle: 'E1 Résultats' })
    expect(results.rows[0][0]).toBe('contenu E1 Résultats')
    expect(stats[0]).toHaveLength(40)
  })

  it('met en cache le lot avec la durée la plus courte et les étiquettes de chaque onglet', async () => {
    await withSheetReadBatching(() => Promise.all([
      getSheetRows('📊 Stats Générales'),
      getAuthenticatedSheetRows('E1 Résultats', { cacheForSeconds: 30 }),
    ]))
    const { next } = dataCalls()[0].init
    expect(next?.revalidate).toBe(30)
    expect(next?.tags).toEqual(['google-sheet', 'google-sheet:donnees-sportives'])
  })

  it('produit la même URL quel que soit l’ordre des lectures', async () => {
    await withSheetReadBatching(() => Promise.all([getSheetRows('📊 Stats Générales'), getSheetRows('📣 Convocations Matchs')]))
    await withSheetReadBatching(() => Promise.all([getSheetRows('📣 Convocations Matchs'), getSheetRows('📊 Stats Générales')]))
    const [first, second] = dataCalls()
    expect(first.url).toBe(second.url)
  })

  it('relit onglet par onglet si le lot échoue, sans faire échouer les autres onglets', async () => {
    const [stats, absent] = await withSheetReadBatching(() => Promise.allSettled([
      getSheetRows('📊 Stats Générales'),
      getAuthenticatedSheetRows('Absent', { cacheForSeconds: 30 }),
    ]))
    expect(stats).toMatchObject({ status: 'fulfilled', value: [expect.arrayContaining(['contenu 📊 Stats Générales'])] })
    expect(absent).toMatchObject({ status: 'rejected', reason: new Error('Impossible de lire l’onglet protégé (400).') })
    expect(dataCalls().map((call) => call.url.includes('batchGet'))).toEqual([true, false, false])
  })

  it('remonte l’erreur d’origine de getSheetRows après le repli', async () => {
    failBatch = true
    const [result] = await withSheetReadBatching(() => Promise.allSettled([
      getSheetRows('Absent'),
      getSheetRows('📊 Stats Générales'),
    ]))
    expect(result).toMatchObject({
      status: 'rejected',
      reason: new Error('Google Sheets a refusé la lecture de l’onglet « Absent » (400).'),
    })
  })

  it('ne regroupe pas hors de withSheetReadBatching', async () => {
    await Promise.all([getSheetRows('📊 Stats Générales'), getSheetRows('📣 Convocations Matchs')])
    expect(dataCalls()).toHaveLength(2)
    expect(dataCalls().some((call) => call.url.includes('batchGet'))).toBe(false)
  })

  it('ne regroupe pas les lectures sans cache, qui doivent rester fraîches', async () => {
    await withSheetReadBatching(() => Promise.all([
      getAuthenticatedSheetRows('E1 Résultats', { cacheForSeconds: 0 }),
      getAuthenticatedSheetRows('📊 Stats Générales', { cacheForSeconds: 0 }),
    ]))
    expect(dataCalls()).toHaveLength(2)
    expect(dataCalls().every((call) => call.init.cache === 'no-store')).toBe(true)
  })

  it('lit une seule fois un onglet demandé deux fois dans le même lot', async () => {
    await withSheetReadBatching(() => Promise.all([
      getSheetRows('📊 Stats Générales'),
      getSheetRows('📊 Stats Générales'),
    ]))
    expect(dataCalls()).toHaveLength(1)
    expect(dataCalls()[0].url).not.toContain('batchGet')
  })
})

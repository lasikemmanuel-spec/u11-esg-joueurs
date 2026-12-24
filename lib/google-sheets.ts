import { AsyncLocalStorage } from 'node:async_hooks'
import crypto from 'node:crypto'
import { revalidateTag } from 'next/cache'
import { parseCsv } from '@/lib/csv'

export const SHEET_ID =
  process.env.GOOGLE_SHEET_ID || '1zDC6a-hTSKFV2E5JHvj382q6eW9-xURii-5r5O_L4n4'

/**
 * Étiquettes du cache des lectures Google Sheets.
 *
 * Toutes les lectures portent SHEET_CACHE_TAG, que le bouton « Actualiser » invalide en bloc.
 * Elles portent aussi l'étiquette de leur groupe, seule invalidée après une écriture :
 * - les onglets administratifs sans formule liée aux autres onglets ont chacun la leur ;
 * - tous les autres onglets (données sportives) partagent la même, car « 📊 Stats Générales »
 *   est calculé par formules à partir des présences, convocations et matchs.
 * Ajouter ici un onglet seulement s'il n'alimente aucune formule d'un autre onglet.
 */
export const SHEET_CACHE_TAG = 'google-sheet'
const SPORT_DATA_CACHE_TAG = 'google-sheet:donnees-sportives'
const METADATA_CACHE_TAG = 'google-sheet:onglets'
const ISOLATED_TABS: Array<{ match: string; tag: string }> = [
  { match: 'comptes educateurs', tag: 'google-sheet:comptes' },
  { match: 'configuration whatsapp', tag: 'google-sheet:whatsapp' },
  { match: 'telephones educateurs', tag: 'google-sheet:telephones' },
  { match: 'annuaire educateurs', tag: 'google-sheet:annuaire' },
  { match: 'photos profils educateurs', tag: 'google-sheet:photos' },
  { match: 'journal modifications', tag: 'google-sheet:journal' },
  { match: 'reglages match direct', tag: 'google-sheet:reglages-match' },
]

function normalizeSheetTitle(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr-FR')
}

function sheetGroupTag(sheetTitle: string) {
  const normalized = normalizeSheetTitle(sheetTitle)
  return ISOLATED_TABS.find((tab) => normalized.includes(tab.match))?.tag ?? SPORT_DATA_CACHE_TAG
}

export function sheetCacheTags(sheetTitle: string | null) {
  return [SHEET_CACHE_TAG, sheetTitle === null ? SPORT_DATA_CACHE_TAG : sheetGroupTag(sheetTitle)]
}

/** Extrait le nom d'onglet d'une plage A1 (« 'Mon onglet'!A2 », « Onglet!A:B », « 'Onglet' »). */
export function sheetTitleFromRange(range: string): string | null {
  const trimmed = range.trim()
  if (trimmed.startsWith("'")) {
    const match = /^'((?:[^']|'')*)'(?:!|$)/.exec(trimmed)
    return match ? match[1].replace(/''/g, "'") : null
  }
  const separator = trimmed.indexOf('!')
  return separator > 0 ? trimmed.slice(0, separator) : null
}

/** Invalide le cache du groupe de l'onglet modifié ; sans onglet identifiable, tout le cache. */
function invalidateSheetCache(sheetTitles: Array<string | null>) {
  const tags = new Set(sheetTitles.map((title) => title === null ? SHEET_CACHE_TAG : sheetGroupTag(title)))
  for (const tag of tags) revalidateTag(tag, { expire: 0 })
}

let cachedAccessToken: { token: string; expiresAt: number } | null = null
const SHEET_METADATA_CACHE_MS = 60_000

type SpreadsheetMetadata = {
  sheets?: Array<{
    properties?: {
      sheetId?: number
      title?: string
      gridProperties?: { columnCount?: number }
    }
  }>
}

let cachedSpreadsheetMetadata: { metadata: SpreadsheetMetadata; expiresAt: number } | null = null
let pendingSpreadsheetMetadata: Promise<SpreadsheetMetadata> | null = null

type GoogleSheetsRequestInit = RequestInit & {
  next?: { revalidate?: number | false; tags?: string[] }
}

const GOOGLE_REQUEST_TIMEOUT_MS = 30_000

async function fetchWithTimeout(
  url: string,
  init: GoogleSheetsRequestInit,
  timeoutMs = GOOGLE_REQUEST_TIMEOUT_MS,
) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('Délai dépassé lors de la communication avec Google. Réessayez dans quelques instants.')
    }
    throw error
  } finally {
    clearTimeout(timeout)
  }
}

async function fetchGoogleSheetsApi(url: string, init: GoogleSheetsRequestInit = {}) {
  const canRetry = (init.method ?? 'GET').toUpperCase() === 'GET'
  const deadline = Date.now() + GOOGLE_REQUEST_TIMEOUT_MS

  for (let attempt = 0; ; attempt += 1) {
    const remainingMs = deadline - Date.now()
    if (remainingMs <= 0) {
      throw new Error('Google Sheets ne répond pas. Réessayez dans quelques instants.')
    }
    const response = await fetchWithTimeout(url, init, remainingMs)
    if (response.status !== 429 || !canRetry || attempt >= 5) return response
    await response.body?.cancel()

    const retryAfter = response.headers.get('retry-after')
    const retryAfterSeconds = retryAfter ? Number(retryAfter) : Number.NaN
    const retryAfterDate = retryAfter && Number.isNaN(retryAfterSeconds)
      ? Date.parse(retryAfter)
      : Number.NaN
    const retryAfterMs = Number.isFinite(retryAfterSeconds)
      ? retryAfterSeconds * 1000
      : Number.isFinite(retryAfterDate)
        ? retryAfterDate - Date.now()
        : 0
    const delayMs = Math.max(0, retryAfterMs) || Math.min(8_000, 500 * 2 ** attempt)
    if (Date.now() + delayMs >= deadline) {
      return response
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs))
  }
}

async function getSpreadsheetMetadata(accessToken: string): Promise<SpreadsheetMetadata> {
  if (cachedSpreadsheetMetadata && Date.now() < cachedSpreadsheetMetadata.expiresAt) {
    return cachedSpreadsheetMetadata.metadata
  }
  if (pendingSpreadsheetMetadata) return pendingSpreadsheetMetadata

  const metadataRequest = (async () => {
    const response = await fetchGoogleSheetsApi(
      `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}?fields=sheets(properties(sheetId,title,gridProperties))`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      },
    )
    if (!response.ok) {
      throw new Error(`Impossible de lire les onglets Google Sheets (${response.status}).`)
    }

    const metadata = await response.json() as SpreadsheetMetadata
    cachedSpreadsheetMetadata = { metadata, expiresAt: Date.now() + SHEET_METADATA_CACHE_MS }
    return metadata
  })()

  pendingSpreadsheetMetadata = metadataRequest
  try {
    return await metadataRequest
  } finally {
    if (pendingSpreadsheetMetadata === metadataRequest) pendingSpreadsheetMetadata = null
  }
}

function invalidateSpreadsheetMetadataCache() {
  cachedSpreadsheetMetadata = null
}

/**
 * Nettoie et formate la clé privée PEM :
 * - Retire les guillemets superflus au début et à la fin (", ')
 * - Remplace les séquences littérales \n par de véritables sauts de ligne
 * - Supprime les retours chariot Windows (\r)
 */
function formatPrivateKey(key: string): string {
  let cleaned = key.trim()
  while (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim()
  }
  return cleaned.replace(/\\n/g, '\n').replace(/\r/g, '').trim()
}

/**
 * Crée un token JWT signé RS256 pour l'authentification avec un Compte de Service Google.
 */
function getServiceAccountJwt(clientEmail: string, privateKey: string): string {
  const now = Math.floor(Date.now() / 1000)
  const header = { alg: 'RS256', typ: 'JWT' }
  const payload = {
    iss: clientEmail,
    scope: 'https://www.googleapis.com/auth/spreadsheets',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now,
  }

  const base64Url = (input: string) =>
    Buffer.from(input)
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')

  const unsignedToken = `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(payload))}`

  const cleanKey = formatPrivateKey(privateKey)
  const sign = crypto.createSign('RSA-SHA256')
  sign.update(unsignedToken)
  const signature = sign
    .sign(cleanKey, 'base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')

  return `${unsignedToken}.${signature}`
}

/**
 * Récupère un token d'accès Google valide :
 * 1. D'abord via Compte de Service (GOOGLE_SERVICE_ACCOUNT_EMAIL et GOOGLE_PRIVATE_KEY) - N'expire jamais !
 * 2. Sinon via OAuth2 classique (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN).
 * Le token est mis en cache mémoire jusqu'à son expiration (~1h).
 */
export async function getGoogleAccessToken(): Promise<string | null> {
  const serviceAccountEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL
  const serviceAccountPrivateKey = process.env.GOOGLE_PRIVATE_KEY

  // Utilise le token en cache s'il est encore valide (avec 60s de marge de sécurité)
  if (cachedAccessToken && Date.now() < cachedAccessToken.expiresAt - 60_000) {
    return cachedAccessToken.token
  }

  // 1. Authentification par Compte de Service (Recommandé)
  if (serviceAccountEmail && serviceAccountPrivateKey) {
    try {
      const assertion = getServiceAccountJwt(serviceAccountEmail, serviceAccountPrivateKey)
      const res = await fetchWithTimeout('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
          assertion,
        }),
        cache: 'no-store',
      })

      if (!res.ok) {
        const errText = await res.text()
        console.error(`Erreur token Compte de Service (${res.status}):`, errText)
        return null
      }

      const data = (await res.json()) as { access_token: string; expires_in: number }
      cachedAccessToken = {
        token: data.access_token,
        expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
      }

      return cachedAccessToken.token
    } catch (err) {
      console.error('Erreur authentification Compte de Service Google:', err)
      return null
    }
  }

  // 2. Authentification par OAuth2 classique (Client ID + Secret + Refresh Token)
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN

  if (clientId && clientSecret && refreshToken) {
    try {
      const res = await fetchWithTimeout('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token',
        }),
        cache: 'no-store',
      })

      if (!res.ok) {
        const errText = await res.text()
        console.error(`Erreur renouvellement token Google OAuth (${res.status}):`, errText)
        return null
      }

      const data = (await res.json()) as { access_token: string; expires_in: number }
      cachedAccessToken = {
        token: data.access_token,
        expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
      }

      return cachedAccessToken.token
    } catch (err) {
      console.error('Erreur lors de la récupération du token Google OAuth:', err)
      return null
    }
  }

  return null
}

type SheetValuesResult = { ok: true; values?: unknown[][] } | { ok: false; status: number }

type PendingSheetRead = {
  sheetTitle: string
  cacheForSeconds: number
  resolve: (result: SheetValuesResult) => void
  reject: (error: unknown) => void
}

type SheetReadBatch = { accessToken: string; reads: PendingSheetRead[] }

/** Délai pendant lequel les lectures lancées ensemble sont regroupées en un seul appel Google. */
const SHEET_READ_BATCH_WINDOW_MS = 10
const sheetReadBatchScope = new AsyncLocalStorage<{ batch: SheetReadBatch | null }>()

/**
 * Regroupe en appels `values:batchGet` les lectures mises en cache lancées dans `load`.
 * Le regroupement reste limité à cet appel : les lectures de deux requêtes ne sont jamais mélangées.
 */
export function withSheetReadBatching<T>(load: () => Promise<T>): Promise<T> {
  return sheetReadBatchScope.run({ batch: null }, load)
}

function sheetValuesUrl(sheetTitle: string) {
  return `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${encodeURIComponent(
    `'${sheetTitle.replace(/'/g, "''")}'`,
  )}?valueRenderOption=FORMATTED_VALUE`
}

function sheetValuesCacheOptions(sheetTitles: string[], cacheForSeconds: number): GoogleSheetsRequestInit {
  return cacheForSeconds > 0
    ? { next: { revalidate: cacheForSeconds, tags: [...new Set(sheetTitles.flatMap(sheetCacheTags))] } }
    : { cache: 'no-store' }
}

async function fetchSheetValues(
  accessToken: string,
  sheetTitle: string,
  cacheForSeconds: number,
): Promise<SheetValuesResult> {
  const response = await fetchGoogleSheetsApi(sheetValuesUrl(sheetTitle), {
    headers: { Authorization: `Bearer ${accessToken}` },
    ...sheetValuesCacheOptions([sheetTitle], cacheForSeconds),
  })
  if (!response.ok) {
    await response.body?.cancel()
    return { ok: false, status: response.status }
  }
  const data = (await response.json()) as { values?: unknown[][] }
  return { ok: true, values: data.values }
}

async function fetchBatchedSheetValues(accessToken: string, sheetTitles: string[], cacheForSeconds: number) {
  const ranges = sheetTitles
    .map((title) => `ranges=${encodeURIComponent(`'${title.replace(/'/g, "''")}'`)}`)
    .join('&')
  const response = await fetchGoogleSheetsApi(
    `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values:batchGet?${ranges}&valueRenderOption=FORMATTED_VALUE`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      ...sheetValuesCacheOptions(sheetTitles, cacheForSeconds),
    },
  )
  if (!response.ok) {
    await response.body?.cancel()
    throw new Error(`Lecture groupée refusée par Google Sheets (${response.status}).`)
  }
  const data = (await response.json()) as { valueRanges?: Array<{ values?: unknown[][] }> }
  if (data.valueRanges?.length !== sheetTitles.length) {
    throw new Error('Réponse groupée de Google Sheets incomplète.')
  }
  return new Map(sheetTitles.map((title, index) => [title, data.valueRanges![index].values]))
}

async function flushSheetReadBatch({ accessToken, reads }: SheetReadBatch) {
  // Titres triés : la même série d'onglets donne la même URL, donc le même cache.
  const sheetTitles = [...new Set(reads.map((read) => read.sheetTitle))].sort()
  const cacheForSeconds = Math.min(...reads.map((read) => read.cacheForSeconds))

  if (sheetTitles.length > 1) {
    try {
      const valuesByTitle = await fetchBatchedSheetValues(accessToken, sheetTitles, cacheForSeconds)
      for (const read of reads) read.resolve({ ok: true, values: valuesByTitle.get(read.sheetTitle) })
      return
    } catch (error) {
      // Un onglet absent ou renommé fait échouer tout le lot : on relit chaque onglet séparément
      // pour que seule la donnée concernée soit en erreur, comme sans regroupement.
      console.warn('Lecture groupée Google Sheets impossible, lecture onglet par onglet:', error)
    }
  }

  const singleReads = new Map<string, Promise<SheetValuesResult>>()
  for (const read of reads) {
    let result = singleReads.get(read.sheetTitle)
    if (!result) {
      result = fetchSheetValues(accessToken, read.sheetTitle, cacheForSeconds)
      singleReads.set(read.sheetTitle, result)
    }
    result.then(read.resolve, read.reject)
  }
}

/** Lit un onglet, regroupé avec les lectures voisines dans un `withSheetReadBatching`. */
function readSheetValues(accessToken: string, sheetTitle: string, cacheForSeconds: number) {
  const scope = sheetReadBatchScope.getStore()
  if (!scope || cacheForSeconds <= 0) return fetchSheetValues(accessToken, sheetTitle, cacheForSeconds)

  return new Promise<SheetValuesResult>((resolve, reject) => {
    if (!scope.batch || scope.batch.accessToken !== accessToken) {
      const batch: SheetReadBatch = { accessToken, reads: [] }
      scope.batch = batch
      setTimeout(() => {
        if (scope.batch === batch) scope.batch = null
        void flushSheetReadBatch(batch)
      }, SHEET_READ_BATCH_WINDOW_MS)
    }
    scope.batch.reads.push({ sheetTitle, cacheForSeconds, resolve, reject })
  })
}

/**
 * Récupère les lignes d'un onglet de la feuille Google Sheet sous forme de tableau 2D (string[][]).
 * 1. Tente d'utiliser l'API officielle Google Sheets v4 avec le token d'accès authentifié.
 * 2. Sans token, essaie l'export CSV public. Une erreur API authentifiée est remontée telle quelle.
 */
export async function getSheetRows(tabName?: string): Promise<string[][]> {
  const accessToken = await getGoogleAccessToken()

  // 1. Appel API Google Sheets v4 authentifié si un token d'accès est disponible
  if (accessToken) {
    try {
      let sheetTitle: string | null = tabName ?? null
      let range = tabName ? `'${tabName.replace(/'/g, "''")}'` : ''

      // Si aucun onglet n'est spécifié (cas du roster), on recherche le premier onglet
      if (!range) {
        const metaRes = await fetchGoogleSheetsApi(
          `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}?fields=sheets.properties.title`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
            next: { revalidate: 300, tags: [SHEET_CACHE_TAG, METADATA_CACHE_TAG] },
          }
        )
        if (!metaRes.ok) {
          throw new Error(`Google Sheets a refusé l’accès au classeur (${metaRes.status}).`)
        }
        const meta = (await metaRes.json()) as {
          sheets?: Array<{ properties?: { title?: string } }>
        }
        const firstTitle = meta.sheets?.[0]?.properties?.title
        if (firstTitle) {
          sheetTitle = firstTitle
          range = `'${firstTitle.replace(/'/g, "''")}'`
        }
      }

      let res: SheetValuesResult
      if (sheetTitle !== null) {
        res = await readSheetValues(accessToken, sheetTitle, 300)
      } else {
        const response = await fetchGoogleSheetsApi(
          `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${encodeURIComponent(range || 'A1:Z500')}?valueRenderOption=FORMATTED_VALUE`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
            next: { revalidate: 300, tags: sheetCacheTags(null) },
          },
        )
        res = response.ok
          ? { ok: true, values: ((await response.json()) as { values?: unknown[][] }).values }
          : { ok: false, status: response.status }
      }

      if (res.ok) {
        const values = res.values
        if (values && Array.isArray(values)) {
          const maxCols = Math.max(
            ...values.map((r) => (Array.isArray(r) ? r.length : 0)),
            40
          )
          return values.map((row) => {
            const cells = (Array.isArray(row) ? row : []).map((c) =>
              c !== null && c !== undefined ? String(c) : ''
            )
            while (cells.length < maxCols) cells.push('')
            return cells
          })
        }
      } else {
        throw new Error(`Google Sheets a refusé la lecture de ${tabName ? `l’onglet « ${tabName} »` : 'la feuille'} (${res.status}).`)
      }
    } catch (err) {
      if (err instanceof Error) throw err
      throw new Error(`Impossible de lire ${tabName ? `l’onglet « ${tabName} »` : 'le Google Sheet'} via l’API Google Sheets.`)
    }
  }

  // 2. Méthode CSV de secours (fonctionne si la feuille est publique ou avec Bearer token)
  const fallbackUrl = tabName
    ? `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
        tabName
      )}`
    : `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv`

  const headers: HeadersInit = {}
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`
  }

  const res = await fetchWithTimeout(fallbackUrl, {
    headers,
    next: { revalidate: 300, tags: sheetCacheTags(tabName ?? null) },
  })

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        `Google Sheets refuse l’accès à ${tabName ? `l’onglet « ${tabName} »` : 'la feuille'} (${res.status}). Vérifiez que GOOGLE_SERVICE_ACCOUNT_EMAIL et GOOGLE_PRIVATE_KEY sont configurés dans l’environnement de déploiement et que le classeur est partagé avec ce compte de service.`,
      )
    }
    throw new Error(
      `Impossible de lire ${tabName ? `l'onglet "${tabName}"` : 'le Google Sheet'} (${res.status})`
    )
  }

  const text = await res.text()
  return parseCsv(text)
}

export async function getAuthenticatedSheetRows(
  tabName?: string,
  options: { cacheForSeconds?: number } = {},
) {
  const accessToken = await getGoogleAccessToken()
  if (!accessToken) throw new Error('Authentification Google indisponible pour les coordonnées éducateurs.')

  const metadata = await getSpreadsheetMetadata(accessToken)
  const sheetTitle = tabName
    ? metadata.sheets?.find((sheet) =>
        normalizeSheetTitle(sheet.properties?.title ?? '').includes(normalizeSheetTitle(tabName)),
      )?.properties?.title
    : metadata.sheets?.[0]?.properties?.title
  if (!sheetTitle) throw new Error('Aucun onglet Google Sheets trouvé.')

  const cacheForSeconds = Number.isSafeInteger(options.cacheForSeconds)
    ? Math.max(0, Math.min(60, options.cacheForSeconds ?? 0))
    : 0
  const response = await readSheetValues(accessToken, sheetTitle, cacheForSeconds)
  if (!response.ok) {
    throw new Error(`Impossible de lire l’onglet protégé (${response.status}).`)
  }

  const rows = response.values ?? []
  const maxColumns = Math.max(...rows.map((row) => row.length), 40)
  return {
    sheetTitle,
    rows: rows.map((row) => {
      const cells = row.map((cell) => cell === null || cell === undefined ? '' : String(cell))
      while (cells.length < maxColumns) cells.push('')
      return cells
    }),
  }
}

export async function ensureAuthenticatedSheetTab(title: string) {
  const accessToken = await getGoogleAccessToken()
  if (!accessToken) throw new Error('Authentification Google indisponible pour créer l’onglet protégé.')

  const metadata = await getSpreadsheetMetadata(accessToken)
  if (metadata.sheets?.some((sheet) => sheet.properties?.title === title)) return

  const response = await fetchGoogleSheetsApi(
    `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests: [{ addSheet: { properties: { title } } }] }),
      cache: 'no-store',
    },
  )
  if (!response.ok) {
    throw new Error(`Impossible de créer l’onglet protégé (${response.status}).`)
  }
  invalidateSpreadsheetMetadataCache()
  revalidateTag(METADATA_CACHE_TAG, { expire: 0 })
  invalidateSheetCache([title])
}

export async function ensureAuthenticatedSheetColumnCount(sheetTitle: string, minimumColumns: number) {
  const accessToken = await getGoogleAccessToken()
  if (!accessToken) throw new Error('Authentification Google indisponible pour modifier les coordonnées.')

  const metadata = await getSpreadsheetMetadata(accessToken)
  const sheet = metadata.sheets?.find((item) => item.properties?.title === sheetTitle)?.properties
  if (!sheet || sheet.sheetId === undefined) throw new Error(`Onglet « ${sheetTitle} » introuvable.`)
  const currentColumns = sheet.gridProperties?.columnCount ?? 0
  if (currentColumns >= minimumColumns) return

  const response = await fetchGoogleSheetsApi(
    `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [{
          appendDimension: {
            sheetId: sheet.sheetId,
            dimension: 'COLUMNS',
            length: minimumColumns - currentColumns,
          },
        }],
      }),
      cache: 'no-store',
    },
  )
  if (!response.ok) throw new Error(`Impossible d’ajouter des colonnes à « ${sheetTitle} » (${response.status}).`)
  invalidateSpreadsheetMetadataCache()
}

/** Écriture en mode RAW : un nombre reste un nombre dans la feuille, une chaîne reste du texte. */
export async function updateAuthenticatedSheetValues(
  updates: Array<{ range: string; values: (string | number)[][] }>,
) {
  const accessToken = await getGoogleAccessToken()
  if (!accessToken) throw new Error('Authentification Google indisponible pour modifier les coordonnées.')

  const response = await fetchGoogleSheetsApi(
    `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values:batchUpdate?valueInputOption=RAW`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ valueInputOption: 'RAW', data: updates }),
      cache: 'no-store',
    },
  )
  if (!response.ok) {
    throw new Error(`Impossible de mettre à jour l’onglet protégé (${response.status}).`)
  }
  invalidateSheetCache(updates.map((update) => sheetTitleFromRange(update.range)))
}

export async function setAuthenticatedSheetDropdownValues(
  sheetTitle: string,
  rowIndex: number,
  columnIndexes: number[],
  values: string[],
) {
  const accessToken = await getGoogleAccessToken()
  if (!accessToken) throw new Error('Authentification Google indisponible pour modifier les listes de résultats.')

  const metadata = await getSpreadsheetMetadata(accessToken)
  const sheet = metadata.sheets?.find((item) => item.properties?.title === sheetTitle)?.properties
  if (sheet?.sheetId === undefined) throw new Error(`Onglet « ${sheetTitle} » introuvable.`)

  const response = await fetchGoogleSheetsApi(
    `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: columnIndexes.map((columnIndex) => ({
          setDataValidation: {
            range: {
              sheetId: sheet.sheetId,
              startRowIndex: rowIndex,
              endRowIndex: rowIndex + 1,
              startColumnIndex: columnIndex,
              endColumnIndex: columnIndex + 1,
            },
            rule: {
              condition: { type: 'ONE_OF_LIST', values: values.map((userEnteredValue) => ({ userEnteredValue })) },
              strict: true,
              showCustomUi: true,
            },
          },
        })),
      }),
      cache: 'no-store',
    },
  )
  if (!response.ok) throw new Error(`Impossible de mettre à jour les listes de résultats dans « ${sheetTitle} » (${response.status}).`)
  invalidateSheetCache([sheetTitle])
}

export async function clearAuthenticatedSheetValues(range: string) {
  const accessToken = await getGoogleAccessToken()
  if (!accessToken) throw new Error('Authentification Google indisponible pour effacer des coordonnées.')

  const response = await fetchGoogleSheetsApi(
    `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${encodeURIComponent(range)}:clear`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    },
  )
  if (!response.ok) {
    throw new Error(`Impossible d’effacer les cellules protégées (${response.status}).`)
  }
  invalidateSheetCache([sheetTitleFromRange(range)])
}

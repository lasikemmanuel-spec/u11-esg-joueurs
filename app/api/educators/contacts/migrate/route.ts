import { NextResponse } from 'next/server'
import { getEducatorSession, isSameOriginRequest } from '@/lib/educator-auth'
import { migrateEducatorPhones } from '@/lib/educator-phones'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Requête non autorisée.' }, { status: 403 })
  }
  if (process.env.VERCEL_ENV !== 'production') {
    return NextResponse.json({ error: 'La saisie est désactivée dans cet aperçu.' }, { status: 403 })
  }

  let educator
  try {
    educator = await getEducatorSession(request)
  } catch (error) {
    console.error('Erreur de vérification de session éducateur:', error)
    return NextResponse.json({ error: 'La connexion éducateur n’est pas disponible.' }, { status: 503 })
  }
  if (!educator) return NextResponse.json({ error: 'Connexion requise.' }, { status: 401 })
  if (educator.role !== 'admin') {
    return NextResponse.json({ error: 'Droits insuffisants.' }, { status: 403 })
  }

  let input: { backupConfirmed?: unknown }
  try {
    input = await request.json()
  } catch {
    return NextResponse.json({ error: 'Confirmez la sauvegarde du classeur avant la migration.' }, { status: 400 })
  }
  if (input.backupConfirmed !== true) {
    return NextResponse.json({ error: 'Confirmez la sauvegarde du classeur avant la migration.' }, { status: 400 })
  }

  try {
    const migratedCount = await migrateEducatorPhones()
    return NextResponse.json(
      { ok: true, migratedCount },
      { headers: { 'Cache-Control': 'no-store, private' } },
    )
  } catch (error) {
    console.error('Erreur de création de l’onglet des téléphones éducateurs:', error)
    return NextResponse.json(
      { error: 'Impossible de créer l’onglet ou de copier les téléphones. Vérifiez les droits Google Sheets.' },
      { status: 500 },
    )
  }
}

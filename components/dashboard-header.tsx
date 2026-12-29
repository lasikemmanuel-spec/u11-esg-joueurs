'use client'

import { LogOut } from 'lucide-react'
import { ClubCrest } from '@/components/club-crest'
import { EducatorAvatar } from '@/components/educator-avatar'
import { RefreshSheetButton } from '@/components/refresh-sheet-button'
import { ThemeToggle } from '@/components/theme-toggle'
import type { ApplicationSession, EducatorIdentity } from '@/components/use-educator-session'

const ROLE_LABELS: Record<EducatorIdentity['role'], string> = {
  admin: 'Admin',
  educator: 'Éducateur',
  reader: 'Lecteur',
}

function syncLabel(applicationSession: ApplicationSession, updatedAt: string | null) {
  if (applicationSession === 'authenticated') {
    return updatedAt ? `Synchronisé le ${updatedAt}` : 'Synchronisation indisponible'
  }
  return applicationSession === 'checking' ? 'Vérification de la connexion…' : 'Données disponibles après connexion'
}

/** Bandeau du club : écusson, thème, actualisation du Sheet et compte connecté. */
export function DashboardHeader({
  educatorIdentity,
  applicationSession,
  updatedAt,
  photoRevision,
  logoutPending,
  logoutError,
  onOpenProfilePhoto,
  onLogout,
}: {
  educatorIdentity: EducatorIdentity | null
  applicationSession: ApplicationSession
  updatedAt: string | null
  photoRevision: number
  logoutPending: boolean
  logoutError: string
  onOpenProfilePhoto: () => void
  onLogout: () => void
}) {
  return (
    <header className="relative z-20 border-b border-[#d4af37]/60 bg-[#0d1738] text-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-3 md:px-6 md:py-4">
        <div className="flex items-center gap-2.5 md:gap-4">
          <ClubCrest className="size-11 shrink-0 rounded-full ring-1 ring-[#d4af37] md:size-14" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-black uppercase leading-tight tracking-wide text-white md:text-2xl">ES Genech</h1>
            <p className="truncate text-xs font-medium text-white/60 md:text-sm">
              U11 · 2026/2027
              <span className="hidden text-amber-300 sm:inline"> · Toujours ensemble, allez l’ESG</span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <ThemeToggle />
            <RefreshSheetButton compact />
            {educatorIdentity && (
              <>
                <button
                  type="button"
                  onClick={onOpenProfilePhoto}
                  aria-label="Afficher ou changer ma photo de profil"
                  title="Ma photo de profil"
                  className="ml-1 shrink-0 rounded-full ring-2 ring-amber-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white"
                >
                  <EducatorAvatar username={educatorIdentity.username} revision={photoRevision} size="size-9 sm:size-10" />
                </button>
                <span className="hidden min-w-0 pl-1 text-xs leading-tight sm:block">
                  <span className="block truncate text-sm font-bold text-white">
                    {educatorIdentity.displayName.trim().split(/\s+/)[0]}
                  </span>
                  <span className="block font-semibold text-amber-300">{ROLE_LABELS[educatorIdentity.role]}</span>
                </span>
                <button
                  type="button"
                  onClick={onLogout}
                  disabled={logoutPending}
                  aria-label="Se déconnecter"
                  title="Se déconnecter"
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-50"
                >
                  <LogOut aria-hidden="true" className="size-4" />
                </button>
              </>
            )}
          </div>
        </div>
        {logoutError && <p role="alert" className="text-right text-xs font-medium text-red-200">{logoutError}</p>}
        <p className="text-right text-[10px] text-white/45">{syncLabel(applicationSession, updatedAt)}</p>
      </div>
    </header>
  )
}

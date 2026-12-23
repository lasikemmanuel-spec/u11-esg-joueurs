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
    <header className="relative z-20 border-b-2 border-[#d4af37] bg-gradient-to-r from-[#172554] via-[#1e3a8a] to-[#172554] text-white shadow-md">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:gap-4 sm:py-5 md:flex-row md:items-center md:justify-between md:px-6 md:py-5">
        <div className="flex items-center gap-3 sm:gap-4 md:gap-5">
          <ClubCrest className="size-14 shrink-0 rounded-full ring-2 ring-[#d4af37] shadow-lg sm:size-16 md:size-20" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="text-xl font-black tracking-wider uppercase text-white sm:text-2xl md:text-3xl">ES Genech</h1>
            <p className="text-xs font-extrabold tracking-wide text-amber-300 sm:text-sm">Toujours ensemble, allez l’ESG</p>
            <p className="text-xs text-white/80 font-medium sm:text-sm">Groupe U11 · Saison 2026/2027</p>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-2 md:items-end">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 md:justify-end">
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <ThemeToggle />
              <RefreshSheetButton compact />
            </div>
            {educatorIdentity && (
              <div className="flex min-w-0 items-center gap-1.5 rounded-xl border border-amber-400/30 bg-white/10 px-2 py-1 backdrop-blur-sm sm:gap-2 sm:px-2.5 sm:py-1.5">
                <button
                  type="button"
                  onClick={onOpenProfilePhoto}
                  aria-label="Afficher ou changer ma photo de profil"
                  title="Ma photo de profil"
                  className="shrink-0 rounded-full ring-2 ring-amber-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white"
                >
                  <EducatorAvatar username={educatorIdentity.username} revision={photoRevision} size="size-10 sm:size-11" />
                </button>
                <span className="min-w-0 text-[11px] font-semibold leading-tight sm:text-xs">
                  <span className="block max-w-20 truncate text-sm font-bold text-white sm:max-w-none">
                    {educatorIdentity.displayName.trim().split(/\s+/)[0]}
                  </span>
                  <span className="block text-amber-300 font-semibold">{ROLE_LABELS[educatorIdentity.role]}</span>
                </span>
                <button
                  type="button"
                  onClick={onLogout}
                  disabled={logoutPending}
                  aria-label="Se déconnecter"
                  title="Se déconnecter"
                  className="inline-flex size-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-white/10 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-50 sm:size-auto sm:min-h-9 sm:px-2.5"
                >
                  <LogOut aria-hidden="true" className="size-3.5" />
                  <span className="hidden sm:inline">Déconnexion</span>
                </button>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            {logoutError && <p role="alert" className="text-xs font-medium text-red-200">{logoutError}</p>}
            <p className="text-[11px] text-white/70">{syncLabel(applicationSession, updatedAt)}</p>
          </div>
        </div>
      </div>
    </header>
  )
}

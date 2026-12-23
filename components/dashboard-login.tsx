'use client'

import { ClubCrest } from '@/components/club-crest'
import type { ApplicationSession, EducatorLoginForm } from '@/components/use-educator-session'

/** Écran affiché tant que personne n'est connecté : vérification, indisponibilité ou formulaire. */
export function DashboardLogin({
  applicationSession,
  login,
}: {
  applicationSession: ApplicationSession
  login: EducatorLoginForm
}) {
  return (
    <section className="mx-auto w-full max-w-md overflow-hidden rounded-2xl border border-amber-400/40 bg-card shadow-2xl">
      <div className="bg-gradient-to-r from-[#172554] via-[#1e3a8a] to-[#172554] p-5 text-center text-white border-b border-amber-400/30">
        <ClubCrest className="mx-auto size-16 ring-2 ring-amber-400/80 shadow-md" />
        <h2 className="mt-3 text-xl font-black text-white">Connexion à l’application</h2>
        <p className="mt-1 text-xs text-amber-300 font-bold">ES Genech · Groupe U11</p>
      </div>
      <div className="p-6">
        {applicationSession === 'checking' ? (
          <p role="status" className="mt-5 text-sm text-center text-muted-foreground">Vérification de la connexion…</p>
        ) : applicationSession === 'unavailable' ? (
          <p role="alert" className="mt-5 text-sm text-center font-medium text-destructive">
            La connexion n’est pas disponible actuellement. Réessayez dans quelques instants.
          </p>
        ) : (
          <form onSubmit={login.submit} className="mt-5 grid gap-3">
            <label className="grid gap-1 text-sm font-semibold">
              Identifiant ou adresse e-mail
              <input
                required
                autoComplete="username"
                value={login.username}
                onChange={(event) => login.setUsername(event.target.value)}
                className="h-11 rounded-lg border border-accent/50 bg-background px-3 font-normal"
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Mot de passe
              <input
                required
                type="password"
                autoComplete="current-password"
                value={login.password}
                onChange={(event) => login.setPassword(event.target.value)}
                className="h-11 rounded-lg border border-accent/50 bg-background px-3 font-normal"
              />
            </label>
            <label className="flex items-center gap-2 pt-1 text-xs text-muted-foreground select-none cursor-pointer">
              <input
                type="checkbox"
                checked={login.rememberMe}
                onChange={(event) => login.setRememberMe(event.target.checked)}
                className="size-4 rounded border-accent/60 accent-primary"
              />
              <span>Rester connecté sur cet appareil (30 jours)</span>
            </label>
            {login.error && <p role="alert" className="text-sm font-medium text-destructive">{login.error}</p>}
            {login.retryAvailable && (
              <p className="text-xs text-muted-foreground">
                Tes identifiants sont conservés. Réessaie quand le service sera de nouveau disponible.
              </p>
            )}
            <button
              type="submit"
              disabled={login.pending}
              className="mt-2 min-h-11 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:brightness-105 active:scale-95 px-4 text-sm font-black text-blue-950 shadow-md transition-all disabled:opacity-50"
            >
              {login.pending ? 'Connexion…' : login.retryAvailable ? 'Réessayer' : 'Se connecter'}
            </button>
          </form>
        )}
      </div>
    </section>
  )
}

import type { FormEvent } from 'react'
import { EducatorAvatar } from '@/components/educator-avatar'

export function EducatorRosterLogin({
  username,
  password,
  photoRevision,
  pending,
  error,
  onUsernameChange,
  onPasswordChange,
  onSubmit,
}: {
  username: string
  password: string
  photoRevision: number
  pending: boolean
  error: string
  onUsernameChange: (value: string) => void
  onPasswordChange: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  return (
    <section aria-label="Connexion éducateur" className="flex flex-col items-center gap-4">
      {error && <p role="alert" className="w-full max-w-md text-sm font-medium text-destructive">{error}</p>}
      <form onSubmit={onSubmit} className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-2xl border border-accent/60 bg-card p-6 shadow-sm">
        <div className="flex justify-center">
          <div className="flex size-36 items-center justify-center rounded-full bg-card shadow-sm ring-1 ring-accent/40">
            <EducatorAvatar username={username} revision={photoRevision} size="size-32" />
          </div>
        </div>
        <h2 id="educator-login-title" className="text-center text-lg font-black text-primary">Connexion éducateur</h2>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Identifiant
          <input
            autoComplete="username"
            value={username}
            onChange={(event) => onUsernameChange(event.target.value)}
            required
            className="h-10 rounded-xl border border-accent/40 bg-background px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Mot de passe
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => onPasswordChange(event.target.value)}
            required
            className="h-10 rounded-xl border border-accent/40 bg-background px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
        <button type="submit" disabled={pending} className="h-10 rounded-xl bg-gradient-to-r from-[#172554] via-[#1e3a8a] to-[#172554] text-amber-300 font-extrabold shadow-md border border-amber-400/40 px-4 text-sm transition hover:brightness-110 disabled:opacity-60">
          {pending ? 'Connexion…' : 'Connexion'}
        </button>
      </form>
    </section>
  )
}

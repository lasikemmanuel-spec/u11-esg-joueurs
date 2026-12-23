import type { ReactNode } from 'react'

/** Écran affiché tant que l'onglet des téléphones chiffrés n'a pas été créé. */
export function PhoneMigrationPanel({
  isAdmin,
  backupConfirmed,
  pending,
  error,
  onBackupConfirmedChange,
  onMigrate,
  directory,
  encryptionCheck,
}: {
  isAdmin: boolean
  backupConfirmed: boolean
  pending: boolean
  error: string
  onBackupConfirmedChange: (confirmed: boolean) => void
  onMigrate: () => void
  directory: ReactNode
  encryptionCheck: ReactNode
}) {
  return (
    <section aria-labelledby="phone-migration-title" className="mx-auto flex w-full max-w-xl flex-col gap-4 rounded-2xl border border-accent/60 bg-card p-5 shadow-sm">
      <div>
        <h2 id="phone-migration-title" className="text-lg font-black text-primary">Création de l’onglet téléphones</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          L’onglet « Téléphones éducateurs » sera créé si nécessaire. Les numéros seront chiffrés dans « Joueurs » et « Téléphones éducateurs » ; l’application les déchiffrera uniquement côté serveur pour les éducateurs connectés. L’historique de Google Sheets peut conserver les anciennes valeurs en clair.
        </p>
        <p className="mt-2 text-sm font-medium text-primary">
          Avant de continuer, crée une copie du classeur avec Google Sheets : Fichier → Créer une copie.
        </p>
      </div>
      {directory}
      {encryptionCheck}
      {isAdmin ? (
        <>
          <label className="flex items-start gap-2 rounded-lg border border-accent/40 bg-muted/50 p-3 text-sm">
            <input
              type="checkbox"
              checked={backupConfirmed}
              onChange={(event) => onBackupConfirmedChange(event.target.checked)}
              className="mt-0.5 size-4 accent-primary"
            />
            <span>J’ai créé une copie de sauvegarde du classeur dans Google Sheets.</span>
          </label>
          <button
            type="button"
            onClick={onMigrate}
            disabled={pending || !backupConfirmed}
            className="min-h-10 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-60"
          >
            {pending ? 'Chiffrement en cours…' : 'Créer l’onglet et chiffrer les numéros'}
          </button>
        </>
      ) : (
        <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          Demandez à un administrateur éducateur de créer l’onglet des téléphones.
        </p>
      )}
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
    </section>
  )
}

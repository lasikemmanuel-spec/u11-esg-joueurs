import { CheckCircle2, LockKeyhole } from 'lucide-react'
import type { PhoneEncryptionDiagnosticsState } from '@/components/use-phone-encryption-diagnostics'

export function PhoneEncryptionButton({ diagnostics }: { diagnostics: PhoneEncryptionDiagnosticsState }) {
  return (
    <button
      type="button"
      onClick={() => void diagnostics.run()}
      disabled={diagnostics.pending}
      aria-label="Vérifier le chiffrement des téléphones"
      title="Vérifier le chiffrement des téléphones"
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-accent/35 bg-background/70 text-xs font-medium text-muted-foreground transition hover:bg-accent/20 hover:text-primary disabled:opacity-50 sm:h-8 sm:w-auto sm:gap-1.5 sm:px-2.5"
    >
      <LockKeyhole aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="sr-only sm:not-sr-only">{diagnostics.pending ? 'Vérification…' : 'Vérifier le chiffrement'}</span>
    </button>
  )
}

/** Résultat de la vérification : le problème trouvé, ou une coche verte si tout va bien. */
export function PhoneEncryptionStatus({ diagnostics }: { diagnostics: PhoneEncryptionDiagnosticsState }) {
  if (diagnostics.error) return <p role="alert" className="mt-1 text-xs text-destructive">{diagnostics.error}</p>
  if (!diagnostics.checked) return null
  return (
    <span
      role="status"
      aria-label="Chiffrement des téléphones vérifié"
      title="Chiffrement des téléphones vérifié"
      className="inline-flex shrink-0 items-center"
    >
      <CheckCircle2 aria-hidden="true" className="size-5 text-emerald-600" />
    </span>
  )
}

export function PhoneEncryptionPanel({ diagnostics }: { diagnostics: PhoneEncryptionDiagnosticsState }) {
  return (
    <div className="flex w-fit max-w-full flex-col items-start gap-2 self-start rounded-xl border border-accent/30 bg-white/60 p-2 dark:bg-card/70">
      <PhoneEncryptionButton diagnostics={diagnostics} />
      <PhoneEncryptionStatus diagnostics={diagnostics} />
    </div>
  )
}

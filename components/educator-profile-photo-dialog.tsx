'use client'

import { X } from 'lucide-react'
import { EducatorProfilePhotoEditor } from '@/components/educator-profile-photo-editor'

/** Fenêtre « Ma photo de profil » ouverte depuis l'avatar du bandeau. */
export function EducatorProfilePhotoDialog({
  username,
  revision,
  onPhotoChange,
  onClose,
}: {
  username: string
  revision: number
  onPhotoChange: () => void
  onClose: () => void
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-photo-dialog-title"
      className="fixed inset-0 z-[70] grid place-items-center bg-[#172554]/60 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section className="w-full max-w-md rounded-2xl border border-accent/60 bg-card p-5 shadow-2xl">
        <header className="mb-4 flex items-center justify-between gap-3">
          <h2 id="profile-photo-dialog-title" className="text-lg font-black text-primary">Ma photo de profil</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="inline-flex size-9 items-center justify-center rounded-full bg-muted text-muted-foreground"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </header>
        <EducatorProfilePhotoEditor username={username} revision={revision} onPhotoChange={onPhotoChange} />
      </section>
    </div>
  )
}

'use client'

import { useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, X } from 'lucide-react'

export type LivePlayerPickerOption = {
  value: string
  label: string
  secondary?: string | null
}

/**
 * Trigger button and modal overlay for selecting a scorer or assister in the live match console.
 * Renders via a portal above the live console to avoid native mobile select popovers.
 */
export function LivePlayerPickerField({
  label,
  dialogTitle,
  dialogSubtitle,
  emptyLabel,
  emptyOptionLabel,
  value,
  options,
  disabled = false,
  onChange,
}: {
  label: string
  dialogTitle: string
  dialogSubtitle?: string
  emptyLabel: string
  emptyOptionLabel?: string
  value: string
  options: LivePlayerPickerOption[]
  disabled?: boolean
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const labelId = useId()
  const titleId = useId()

  const selectedOption = options.find((option) => option.value === value) ?? null
  const isDialogOpen = open && !disabled

  useEffect(() => {
    if (!isDialogOpen) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
      setOpen(false)
    }

    // Use capture phase so Escape closes this modal before the parent LiveMatchConsole listener runs.
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [isDialogOpen])

  const selectValue = (nextValue: string) => {
    onChange(nextValue)
    setOpen(false)
  }

  return (
    <div className="text-xs font-semibold text-white/70">
      <span id={labelId} className="block">
        {label}
      </span>
      <button
        type="button"
        disabled={disabled}
        aria-labelledby={labelId}
        aria-haspopup="dialog"
        aria-expanded={isDialogOpen}
        onClick={() => setOpen(true)}
        className={`mt-1 flex min-h-10 w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:opacity-50 ${
          selectedOption
            ? 'border-emerald-300/45 bg-[#15285c] font-semibold text-white'
            : 'border-white/15 bg-[#101c41] text-white/70 hover:border-white/30 hover:text-white'
        }`}
      >
        <span className="min-w-0 truncate">{selectedOption ? selectedOption.label : emptyLabel}</span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-white/60" />
      </button>

      {isDialogOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-[#07102a]/80 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="flex max-h-[82dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/20 bg-[#101c41] text-white shadow-2xl"
          >
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#14234e] px-4 py-3">
              <div className="min-w-0">
                <h4 id={titleId} className="truncate text-base font-black text-white">
                  {dialogTitle}
                </h4>
                {dialogSubtitle && (
                  <p className="truncate text-xs text-white/60">{dialogSubtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fermer la sélection"
                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </header>

            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
              <button
                type="button"
                onClick={() => selectValue('')}
                className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                  value === ''
                    ? 'border-amber-300/60 bg-amber-300/15 text-amber-100'
                    : 'border-white/10 bg-white/[0.04] text-white/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="min-w-0 truncate">{emptyOptionLabel ?? emptyLabel}</span>
                {value === '' && <Check aria-hidden="true" className="size-4 shrink-0 text-amber-300" />}
              </button>

              {options.length === 0 ? (
                <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-4 text-center text-xs text-white/55">
                  Aucun joueur disponible.
                </p>
              ) : (
                options.map((option) => {
                  const isSelected = option.value === value
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => selectValue(option.value)}
                      className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm font-bold transition ${
                        isSelected
                          ? 'border-emerald-400/70 bg-emerald-400/20 text-emerald-100 shadow-sm'
                          : 'border-white/10 bg-white/[0.06] text-white hover:border-white/25 hover:bg-white/15'
                      }`}
                    >
                      <span className="min-w-0 flex-1 truncate">{option.label}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        {option.secondary && (
                          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white/70">
                            {option.secondary}
                          </span>
                        )}
                        {isSelected && <Check aria-hidden="true" className="size-4 text-emerald-300" />}
                      </span>
                    </button>
                  )
                })
              )}
            </div>
          </section>
        </div>,
        document.body,
      )}
    </div>
  )
}

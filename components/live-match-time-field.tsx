'use client'

/** Saisie d'un temps en minutes et secondes. */
export function LiveMatchTimeField({
  value,
  disabled,
  label,
  onChange,
  inputClassName = 'border-white/15 bg-[#09142f] text-white',
}: {
  value: number
  disabled: boolean
  label: string
  onChange: (seconds: number) => void
  inputClassName?: string
}) {
  const minutes = Math.floor(value / 60)
  const seconds = value % 60
  const className = `h-11 w-14 rounded-lg border text-center text-base font-black ${inputClassName}`
  return (
    <span className="inline-flex items-center gap-1">
      <input
        type="number"
        inputMode="numeric"
        min={0}
        value={minutes}
        disabled={disabled}
        onChange={(event) => onChange(Math.max(0, Math.trunc(Number(event.target.value))) * 60 + seconds)}
        aria-label={`${label} : minutes`}
        className={className}
      />
      <span aria-hidden="true" className="font-black">:</span>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={59}
        value={String(seconds).padStart(2, '0')}
        disabled={disabled}
        onChange={(event) => onChange(minutes * 60 + Math.min(59, Math.max(0, Math.trunc(Number(event.target.value.slice(-2))))))}
        aria-label={`${label} : secondes`}
        className={className}
      />
    </span>
  )
}

'use client'

import { Minus, Plus } from 'lucide-react'
import type { TournamentMatchForm } from '@/components/use-tournament-match-form'

function ScoreSide({
  title,
  titleClassName,
  value,
  inputLabel,
  removeLabel,
  addLabel,
  onChange,
}: {
  title: string
  titleClassName: string
  value: string
  inputLabel: string
  removeLabel: string
  addLabel: string
  onChange: (value: string) => void
}) {
  return (
    <div className="text-center">
      <p className={titleClassName}>{title}</p>
      <div className="mt-1.5 flex items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange(String(Math.max(0, (Number(value) || 0) - 1)))}
          aria-label={removeLabel}
          className="grid size-9 place-items-center rounded-lg border border-border bg-muted hover:bg-muted/80"
        >
          <Minus aria-hidden="true" className="size-4" />
        </button>
        <input
          type="number"
          min={0}
          max={99}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-label={inputLabel}
          className="h-10 w-14 rounded-lg border border-border bg-background text-center font-mono text-xl font-black"
        />
        <button
          type="button"
          onClick={() => onChange(String((Number(value) || 0) + 1))}
          aria-label={addLabel}
          className="grid size-9 place-items-center rounded-lg border border-border bg-muted hover:bg-muted/80"
        >
          <Plus aria-hidden="true" className="size-4" />
        </button>
      </div>
    </div>
  )
}

/** Score ESG – adversaire, et tirs au but quand le match est nul. */
export function TournamentMatchScore({ form }: { form: TournamentMatchForm }) {
  return (
    <>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-xl border border-border bg-background p-3">
        <ScoreSide
          title="ESG"
          titleClassName="text-[11px] font-black uppercase text-sky-700 dark:text-sky-300"
          value={form.goalsFor}
          inputLabel="Buts ESG"
          removeLabel="Retirer un but ESG"
          addLabel="Ajouter un but ESG"
          onChange={form.setGoalsFor}
        />
        <span className="text-xl font-black text-muted-foreground">–</span>
        <ScoreSide
          title={form.opponent || 'Adversaire'}
          titleClassName="truncate text-[11px] font-black uppercase text-muted-foreground"
          value={form.goalsAgainst}
          inputLabel="Buts adversaire"
          removeLabel="Retirer un but adverse"
          addLabel="Ajouter un but adverse"
          onChange={form.setGoalsAgainst}
        />
      </div>

      {form.isDraw && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-300/10 p-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-black">
            <input
              type="checkbox"
              checked={form.hasShootout}
              onChange={(event) => form.setHasShootout(event.target.checked)}
              className="size-4 accent-[#1e3a8a]"
            />
            Départagé aux tirs au but (TAB)
          </label>
          {form.hasShootout && (
            <div className="mt-2 flex items-center gap-3 text-xs font-bold">
              <label className="flex items-center gap-1.5">
                TAB ESG
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={form.shootoutFor}
                  onChange={(event) => form.setShootoutFor(event.target.value)}
                  className="h-9 w-14 rounded-lg border border-border bg-background text-center font-mono font-black"
                />
              </label>
              <span>–</span>
              <label className="flex items-center gap-1.5">
                TAB Adv.
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={form.shootoutAgainst}
                  onChange={(event) => form.setShootoutAgainst(event.target.value)}
                  className="h-9 w-14 rounded-lg border border-border bg-background text-center font-mono font-black"
                />
              </label>
            </div>
          )}
        </div>
      )}
    </>
  )
}

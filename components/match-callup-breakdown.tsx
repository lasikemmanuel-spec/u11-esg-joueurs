import type { Convocation } from '@/lib/convocations'
import type { MatchResult, TeamMatchResults } from '@/lib/match-results'
import type { CohesionDay } from '@/lib/cohesion'
import { isForfeitMatchResultLabel } from '@/lib/match-result-options'
import { ClubCrest } from '@/components/club-crest'

const PRESENT_STATUSES = new Set(['present'])

function sortKey(date: string) {
  const dayFirst = date.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/)
  if (dayFirst) {
    const [, day, month, year] = dayFirst.map(Number)
    return new Date(year, month - 1, day).getTime()
  }

  const yearFirst = date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (yearFirst) {
    const [, year, month, day] = yearFirst.map(Number)
    return new Date(year, month - 1, day).getTime()
  }

  return Number.NaN
}

function dateKey(date: string) {
  const dayFirst = date.match(/^(\d{1,2})[/. -](\d{1,2})(?:[/. -](\d{4}))?$/)
  if (dayFirst) {
    const [, day, month, year] = dayFirst
    const monthDay = `${month.padStart(2, '0')}-${day.padStart(2, '0')}`
    return year ? `${year}-${monthDay}` : monthDay
  }

  const yearFirst = date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (yearFirst) {
    const [, year, month, day] = yearFirst
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  }

  return date.trim().toLocaleLowerCase('fr-FR')
}

function getMatchFormat(type: string | null) {
  const normalizedType = type
    ?.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('fr-FR') ?? ''

  if (/tournoi|plateau|festival/.test(normalizedType)) {
    return { label: 'Tournoi', size: 12 }
  }
  if (/championnat|district/.test(normalizedType)) {
    return { label: 'Championnat', size: 11 }
  }
  if (/amical/.test(normalizedType)) {
    return { label: 'Amical', size: 11 }
  }
  if (/entrainement/.test(normalizedType)) {
    return { label: 'Entraînement', size: 12 }
  }
  return null
}

type MatchHistoryRow = {
  date: string
  key: string
  kind: 'match' | 'cohesion' | 'combined-tournament'
  values: { equipe1: number; equipe2: number; presents: number }
  formats: {
    E1: ReturnType<typeof getMatchFormat>
    E2: ReturnType<typeof getMatchFormat>
  }
}

export function MatchCallupBreakdown({
  convocations,
  presentCounts,
  matchResults,
  cohesionDays,
  invitedCount,
  dataErrors,
}: {
  convocations: Convocation[]
  presentCounts: Record<string, number>
  matchResults: TeamMatchResults
  cohesionDays: CohesionDay[]
  invitedCount: number
  dataErrors: string[]
}) {
  const byDate = new Map<string, { equipe1: number; equipe2: number; presents: number }>()

  for (const player of convocations) {
    for (const match of player.matches) {
      if (!match.date) continue

      const current = byDate.get(match.date) ?? { equipe1: 0, equipe2: 0, presents: 0 }

      if (match.team === 'E1' || match.team === 'E1+E2') current.equipe1 += 1
      if (match.team === 'E2' || match.team === 'E1+E2') current.equipe2 += 1
      if (PRESENT_STATUSES.has(match.status)) current.presents += 1

      byDate.set(match.date, current)
    }
  }

  for (const [date, count] of Object.entries(presentCounts)) {
    const current = byDate.get(date)
    if (current) current.presents = count
  }

  const typeByTeamAndDate = {
    E1: new Map<string, string>(),
    E2: new Map<string, string>(),
  }
  for (const team of ['E1', 'E2'] as const) {
    for (const match of matchResults.matchTypes[team]) {
      typeByTeamAndDate[team].set(dateKey(match.date), match.type)
    }
  }

  const rows: MatchHistoryRow[] = [...byDate.entries()].map(([date, values]) => {
    const formats = {
      E1: getMatchFormat(typeByTeamAndDate.E1.get(dateKey(date)) ?? null),
      E2: getMatchFormat(typeByTeamAndDate.E2.get(dateKey(date)) ?? null),
    }
    return {
      date,
      key: `match-${date}`,
      kind: formats.E1?.label === 'Tournoi' || formats.E2?.label === 'Tournoi'
        ? 'combined-tournament' as const
        : 'match' as const,
      values,
      formats,
    }
  })

  for (const [index, day] of cohesionDays.entries()) {
    rows.push({
      date: day.date,
      key: `cohesion-${day.date}-${index}`,
      kind: 'cohesion',
      values: { equipe1: 0, equipe2: 0, presents: day.presentCount },
      formats: { E1: null, E2: null },
    })
  }

  rows.sort(({ date: a }, { date: b }) => {
    const timeA = sortKey(a)
    const timeB = sortKey(b)
    return Number.isNaN(timeA) || Number.isNaN(timeB)
      ? a.localeCompare(b, 'fr', { numeric: true, sensitivity: 'base' })
      : timeA - timeB
  })

  const resultTeams: { key: 'E1' | 'E2'; label: string }[] = [
    { key: 'E1', label: 'Équipe 1' },
    { key: 'E2', label: 'Équipe 2' },
  ]

  function summarize(results: MatchResult[]) {
    return results.reduce(
      (summary, match) => {
        summary[match.outcome] += 1
        if (isForfeitMatchResultLabel(match.resultLabel ?? '')) summary.forfeits += 1
        summary.goalsFor += match.goalsFor
        summary.goalsAgainst += match.goalsAgainst
        return summary
      },
      { win: 0, draw: 0, loss: 0, forfeits: 0, goalsFor: 0, goalsAgainst: 0 },
    )
  }

  const groupResults = [...matchResults.E1, ...matchResults.E2]
  const groupSummary = summarize(groupResults)
  const groupGoalDifference = groupSummary.goalsFor - groupSummary.goalsAgainst

  const outcomeLabel = (outcome: MatchResult['outcome']) => {
    if (outcome === 'win') return 'Victoire'
    if (outcome === 'draw') return 'Nul'
    return 'Défaite'
  }

  return (
    <div className="flex flex-col gap-5">
      {dataErrors.length > 0 && (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          Certaines données n’ont pas pu être chargées :
          {' '}
          {dataErrors.map((source) => source === 'convocations'
            ? 'convocations'
            : source === 'cohesion'
              ? 'journées de cohésion'
              : 'scores').join(' et ')}.
          Vérifiez que le compte de service GCP peut lire les onglets concernés du classeur.
        </p>
      )}
      <section aria-label="Bilan des équipes" className="flex flex-col gap-4">
        <article aria-labelledby="group-results-title" className="overflow-hidden rounded-xl border border-accent/70 bg-gradient-to-br from-secondary via-card to-accent/10 shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#172554] via-[#1e3a8a] to-[#172554] px-5 py-4 text-white border-b border-amber-400/30">
            <div className="flex items-center gap-3">
              <ClubCrest className="size-9 shrink-0 ring-1 ring-amber-400/80 shadow-sm" />
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-300">Bilan général</p>
                <h3 id="group-results-title" className="text-lg font-black text-white">Groupe U11</h3>
              </div>
            </div>
            <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-black text-blue-950 shadow-sm">
              {groupResults.length} match{groupResults.length === 1 ? '' : 's'}
            </span>
          </header>
          {groupResults.length > 0 ? (
            <>
              <dl className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  { label: 'Victoires', value: groupSummary.win },
                  { label: 'Nuls', value: groupSummary.draw },
                  { label: 'Défaites', value: groupSummary.loss },
                  { label: 'Victoires par forfait', value: groupSummary.forfeits },
                  { label: 'Buts marqués', value: groupSummary.goalsFor },
                  { label: 'Buts encaissés', value: groupSummary.goalsAgainst },
                  { label: 'Différence', value: `${groupGoalDifference > 0 ? '+' : ''}${groupGoalDifference}` },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg border border-accent/40 bg-card/90 px-3 py-3 shadow-sm">
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-primary/70">{item.label}</dt>
                    <dd className="mt-1 font-mono text-2xl font-bold text-primary">{item.value}</dd>
                  </div>
                ))}
              </dl>
              <p className="border-t border-accent/40 px-4 py-3 text-xs text-muted-foreground">
                Total combiné des résultats enregistrés pour les deux équipes.
              </p>
            </>
          ) : (
            <p className="px-5 py-6 text-sm text-muted-foreground">Aucun score renseigné pour le groupe U11.</p>
          )}
        </article>
        <div className="grid gap-4 xl:grid-cols-2">
          {resultTeams.map(({ key, label }) => {
            const results = matchResults[key]
            const summary = summarize(results)
            const goalDifference = summary.goalsFor - summary.goalsAgainst
            const styles = {
              panel: 'border-accent/60 bg-gradient-to-br from-secondary via-card to-accent/10',
              badge: 'bg-accent text-accent-foreground',
              win: 'text-emerald-700',
              draw: 'text-amber-700',
              loss: 'text-rose-700',
            }

            return (
              <article key={key} className={`overflow-hidden rounded-xl border shadow-sm ${styles.panel}`}>
                <header className={`flex items-center justify-between gap-3 px-5 py-3.5 border-b shadow-sm ${
                  key === 'E1'
                    ? 'bg-gradient-to-r from-[#172554] via-[#1e3a8a] to-[#172554] text-white border-amber-400/30'
                    : 'bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-blue-950 border-blue-950/20'
                }`}>
                  <div className="flex items-center gap-2.5">
                    <ClubCrest className={`size-7 shrink-0 ring-1 shadow-sm ${key === 'E1' ? 'ring-amber-400/80' : 'ring-blue-950/40'}`} />
                    <div>
                      <p className={`text-[10px] font-bold uppercase tracking-[0.16em] ${key === 'E1' ? 'text-amber-300' : 'text-blue-950/80'}`}>Saison 2026-2027</p>
                      <h3 className="text-base font-black tracking-tight">{label}</h3>
                    </div>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-black shadow-sm ${
                    key === 'E1' ? 'bg-amber-400 text-blue-950' : 'bg-[#172554] text-white'
                  }`}>
                    {results.length} match{results.length === 1 ? '' : 's'}
                  </span>
                </header>

                {results.length > 0 ? (
                  <>
                    <div className="grid grid-cols-3 gap-2 px-4 pt-4 text-center">
                      <div className="rounded-lg bg-background/80 px-2 py-3">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Victoires</p>
                        <p className={`mt-1 font-mono text-2xl font-bold ${styles.win}`}>{summary.win}</p>
                      </div>
                      <div className="rounded-lg bg-background/80 px-2 py-3">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Nuls</p>
                        <p className={`mt-1 font-mono text-2xl font-bold ${styles.draw}`}>{summary.draw}</p>
                      </div>
                      <div className="rounded-lg bg-background/80 px-2 py-3">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Défaites</p>
                        <p className={`mt-1 font-mono text-2xl font-bold ${styles.loss}`}>{summary.loss}</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-center gap-6 px-4 py-4">
                      <div className="text-center">
                        <p className="text-xs text-muted-foreground">Buts marqués</p>
                        <p className="font-mono text-xl font-bold">{summary.goalsFor}</p>
                      </div>
                      <span aria-hidden="true" className="text-muted-foreground">—</span>
                      <div className="text-center">
                        <p className="text-xs text-muted-foreground">Buts encaissés</p>
                        <p className="font-mono text-xl font-bold">{summary.goalsAgainst}</p>
                      </div>
                      <span className="rounded-full bg-background/80 px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                        Diff. {goalDifference > 0 ? '+' : ''}{goalDifference}
                      </span>
                    </div>
                    <div className="border-t border-border/60 bg-background/50 px-4 py-3">
                      <p className="mb-2 text-xs font-semibold text-muted-foreground">Derniers résultats</p>
                      <ol className="flex flex-col gap-2">
                        {[...results].reverse().slice(0, 4).map((match) => {
                          const badge = match.outcome === 'win'
                            ? 'bg-emerald-100 text-emerald-800'
                            : match.outcome === 'draw'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'

                          return (
                            <li key={`${key}-${match.date}`} className="flex items-center gap-2 text-xs">
                              <span className="w-[4.5rem] shrink-0 font-mono text-muted-foreground">{match.date.slice(0, 5)}</span>
                              <span className="min-w-0 flex-1 truncate">{match.opponent ?? 'Adversaire'}</span>
                              <span className="font-mono font-semibold">{match.goalsFor}–{match.goalsAgainst}</span>
                              <span className={`w-[4.5rem] rounded-full px-2 py-1 text-center font-medium ${badge}`}>
                                {outcomeLabel(match.outcome)}
                              </span>
                            </li>
                          )
                        })}
                      </ol>
                    </div>
                  </>
                ) : (
                  <p className="px-5 py-8 text-center text-sm text-muted-foreground">
                    Aucun score renseigné pour cette équipe.
                  </p>
                )}
              </article>
            )
          })}
        </div>
      </section>

      <section aria-labelledby="match-callups-title" className="overflow-hidden rounded-xl border border-accent/70 bg-card shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-3 bg-primary px-4 py-3 text-primary-foreground sm:px-5 sm:py-4">
          <div className="flex items-center gap-3">
            <ClubCrest className="size-10 ring-2 ring-accent sm:size-12" />
            <div>
              <h2 id="match-callups-title" className="font-bold">Matchs et journées de cohésion</h2>
              <p className="mt-0.5 text-xs text-primary-foreground/75">Effectifs invités et présences.</p>
            </div>
          </div>
          {rows.length > 0 && (
            <span className="inline-flex w-fit rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-accent-foreground">
              {rows.length} événement{rows.length > 1 ? 's' : ''}
            </span>
          )}
        </header>

        {rows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] table-fixed border-collapse text-center sm:min-w-0">
              <caption className="sr-only">Effectifs convoqués par équipe, journées de cohésion et présences</caption>
              <thead className="bg-primary text-primary-foreground">
                <tr>
                  <th scope="col" className="w-[28%] px-1.5 py-2 text-left text-[9px] font-bold uppercase tracking-wide text-accent sm:px-3 sm:text-xs">
                    Match / événement
                  </th>
                  <th scope="col" className="w-[24%] px-0.5 py-2 text-[9px] font-bold uppercase tracking-wide sm:px-2 sm:text-xs">
                    Éq. 1
                  </th>
                  <th scope="col" className="w-[24%] px-0.5 py-2 text-[9px] font-bold uppercase tracking-wide sm:px-2 sm:text-xs">
                    Éq. 2
                  </th>
                  <th scope="col" className="w-[24%] px-0.5 py-2 text-[8px] font-bold uppercase leading-tight tracking-wide sm:px-2 sm:text-xs">
                    Présents
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map(({ date, key, kind, values, formats }, index) => (
                  <tr key={key} className={`${index % 2 === 0 ? 'bg-card' : 'bg-secondary/25'} transition-colors hover:bg-accent/10`}>
                    <th scope="row" className="px-1.5 py-2 text-left sm:px-3">
                      <time className="block whitespace-nowrap font-mono text-[10px] font-bold text-primary sm:text-xs">{date}</time>
                      {kind !== 'match' && (
                        <span className="mt-0.5 block text-[8px] font-semibold uppercase leading-tight text-muted-foreground sm:text-[10px]">
                          {kind === 'cohesion' ? 'Journée cohésion' : 'Tournoi · E1 + E2'}
                        </span>
                      )}
                    </th>
                    {kind === 'cohesion' ? (
                      <td colSpan={3} className="border-l border-border/70 bg-accent/5 px-0.5 py-1.5 sm:px-2">
                        <span className="block font-mono text-sm font-black text-primary sm:text-base">{values.presents}</span>
                        <span className="block text-[8px] font-semibold uppercase leading-tight text-muted-foreground sm:text-[10px]">
                          Présents · groupe E1 + E2
                        </span>
                        <span className="block whitespace-nowrap text-[8px] font-semibold leading-tight text-muted-foreground sm:text-[10px]">
                          {values.presents} / {invitedCount} joueurs
                        </span>
                        {invitedCount > 0 && (
                          <span className="block text-[8px] font-semibold leading-tight text-emerald-800 dark:text-emerald-200 sm:text-[10px]">
                            {Math.round(values.presents / invitedCount * 100)}% présents
                          </span>
                        )}
                      </td>
                    ) : kind === 'combined-tournament' ? (
                      <td colSpan={2} className="border-l border-border/70 px-0.5 py-1.5 sm:px-2">
                        <span className="block font-mono text-sm font-black text-primary sm:text-base">
                          {values.equipe1 + values.equipe2} / {invitedCount} joueurs
                        </span>
                        <span className="block text-[8px] font-semibold uppercase leading-tight text-muted-foreground sm:text-[10px]">
                          Sélectionnés · E1 + E2
                        </span>
                      </td>
                    ) : (
                      ([
                        { key: 'E1', count: values.equipe1, format: formats.E1 },
                        { key: 'E2', count: values.equipe2, format: formats.E2 },
                      ] as const).map(({ key: teamKey, count, format }) => (
                        <td key={teamKey} className="border-l border-border/70 px-0.5 py-1.5 sm:px-2">
                          <span className="block font-mono text-sm font-black text-primary sm:text-base">{count}</span>
                          <span className="block truncate text-[8px] font-semibold uppercase leading-tight text-muted-foreground sm:text-[10px]">
                            {format?.label ?? 'Type n.c.'}
                          </span>
                          <span className="block whitespace-nowrap text-[8px] font-semibold leading-tight text-muted-foreground sm:text-[10px]">
                            {format ? `${count} / ${format.size} joueurs` : 'effectif n.c.'}
                          </span>
                        </td>
                      ))
                    )}
                    {kind !== 'cohesion' && (
                      <td className="border-l border-emerald-200/70 bg-emerald-50/60 px-0.5 py-1.5 dark:border-emerald-900/50 dark:bg-emerald-950/20 sm:px-2">
                        <span className="block font-mono text-sm font-black text-emerald-800 dark:text-emerald-200 sm:text-base">{values.presents}</span>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Aucune donnée de convocation disponible.</p>
        )}
      </section>

    </div>
  )
}

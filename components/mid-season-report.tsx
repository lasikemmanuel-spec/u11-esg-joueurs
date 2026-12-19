'use client'

import { useMemo, useState } from 'react'
import { Activity, CalendarCheck2, Download, Handshake, MapPin, PartyPopper, Shirt, Users } from 'lucide-react'
import { ClubCrest } from '@/components/club-crest'
import type { CohesionDay } from '@/lib/cohesion'
import type { Convocation } from '@/lib/convocations'
import {
  buildMidSeasonReport,
  describeMatchDayCoverage,
  describeMatchDayNeed,
  describeMatchDayTeams,
  formatReportShortDate,
  formatReportDate,
  formatReportDayMonth,
  formatReportDecimal,
  formatReportIre,
  formatReportPercent,
} from '@/lib/mid-season-report'
import type { PublicPlayer } from '@/lib/players'
import type { MidSeasonMatchTypes } from '@/lib/mid-season-report'
import type { PlayerStats } from '@/lib/stats-shared'
import type { PlanningEvent } from '@/lib/team-planning-shared'
import type { TrainingAttendanceSession } from '@/lib/training-attendance-shared'

function todayInParis() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date())
}

function plural(count: number, word: string) {
  return `${count} ${word}${count > 1 ? 's' : ''}`
}

function MonthlyRateBars({ rows, label }: {
  label: string
  rows: { key: string; label: string; rate: number | null; detail: string }[]
}) {
  return (
    <ul aria-label={label} className="flex flex-col gap-3">
      {rows.map((row) => (
        <li key={row.key} className="grid grid-cols-[5.5rem_1fr_3.5rem] items-center gap-x-3 gap-y-1">
          <span className="text-sm font-bold text-foreground">{row.label}</span>
          <span
            role="img"
            aria-label={`${row.label} : ${row.rate === null ? 'aucune donnée' : `${row.rate} %`}`}
            title={row.rate === null ? 'Aucune donnée' : `${row.label} : ${row.rate} %`}
            className="h-3 overflow-hidden rounded-full bg-muted"
          >
            <span
              className="block h-full rounded-full bg-[#1e3a8a] dark:bg-amber-300"
              style={{ width: `${row.rate ?? 0}%` }}
            />
          </span>
          <span className="text-right font-mono text-base font-black tabular-nums text-foreground">
            {formatReportPercent(row.rate)}
          </span>
          <span className="col-start-2 col-end-4 text-xs text-muted-foreground">{row.detail}</span>
        </li>
      ))}
    </ul>
  )
}

export function MidSeasonReport({
  rosterPlayers,
  trainingAttendance,
  convocations,
  cohesionDays,
  cohesionEvents,
  matchTypes,
  playerStats,
}: {
  rosterPlayers: PublicPlayer[]
  trainingAttendance: TrainingAttendanceSession[]
  convocations: Convocation[]
  cohesionDays: CohesionDay[]
  cohesionEvents: PlanningEvent[]
  matchTypes: MidSeasonMatchTypes
  playerStats: PlayerStats[]
}) {
  const report = useMemo(() => buildMidSeasonReport({
    rosterPlayers,
    trainingAttendance,
    convocations,
      cohesionDays,
    cohesionEvents,
    matchTypes,
    playerStats,
    today: todayInParis(),
  }), [rosterPlayers, trainingAttendance, convocations, cohesionDays, cohesionEvents, matchTypes, playerStats])
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const { training, matches, cohesion } = report
  const { distribution } = training
  const { ire } = report
  const ireLevels = [
    { key: 'fair', label: 'Équilibrés (0,90 à 1,10)', count: ire.fair, color: 'bg-[#b8860b] dark:bg-amber-300' },
    { key: 'under', label: 'Moins convoqués (< 0,90)', count: ire.under, color: 'bg-[#a9b8e3] dark:bg-slate-400' },
    { key: 'over', label: 'Plus convoqués (> 1,10)', count: ire.over, color: 'bg-[#1e3a8a] dark:bg-sky-400' },
  ]
  const ireMeasured = ire.fair + ire.under + ire.over
  const distributionTotal = distribution.high + distribution.medium + distribution.low

  const keyFigures = [
    { label: 'Présence aux entraînements', value: formatReportPercent(training.rate), detail: plural(training.sessions, 'séance'), icon: Activity },
    { label: 'Joueurs par séance', value: formatReportDecimal(training.averagePresent), detail: 'en moyenne', icon: Users },
    { label: 'Absences prévenues', value: formatReportPercent(training.notifiedAbsenceRate), detail: 'sur toutes les absences', icon: CalendarCheck2 },
    { label: 'Présents par journée de match', value: `${formatReportDecimal(matches.averagePresent)} / ${report.rosterSize}`, detail: `${formatReportDecimal(matches.averageAbsent)} absents en moyenne · ${plural(matches.matchDays, 'journée')}`, icon: Shirt },
    { label: 'Ont joué au moins un match', value: `${matches.playersWhoPlayed} / ${report.rosterSize}`, detail: 'joueurs du groupe', icon: Handshake },
    { label: 'Moments de cohésion', value: `${cohesion.held}`, detail: cohesion.averageRate === null ? 'vécus ensemble' : `${formatReportPercent(cohesion.averageRate)} du groupe en moyenne`, icon: PartyPopper },
  ]
  const levels = [
    { key: 'high', label: '80 % et plus', count: distribution.high, color: 'bg-[#172554] dark:bg-amber-300' },
    { key: 'medium', label: 'De 60 à 79 %', count: distribution.medium, color: 'bg-[#4f6bbf] dark:bg-amber-500' },
    { key: 'low', label: 'Moins de 60 %', count: distribution.low, color: 'bg-[#a9b8e3] dark:bg-amber-800' },
  ]

  const exportPdf = async () => {
    setExporting(true)
    setExportError('')
    try {
      const { exportMidSeasonReportPdf } = await import('@/components/mid-season-report-pdf')
      await exportMidSeasonReportPdf(report)
    } catch (error) {
      console.error('Impossible de générer le PDF du bilan mi-saison:', error)
      setExportError('Le PDF n’a pas pu être généré. Réessaie dans un instant.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <section
      aria-labelledby="mid-season-title"
      className="overflow-hidden rounded-3xl border-2 border-[#d4af37]/50 bg-card shadow-lg shadow-[#172554]/10"
    >
      <header className="border-b border-[#d4af37]/50 bg-gradient-to-br from-[#101b40] via-[#1d397f] to-[#12224e] px-4 py-4 text-white sm:px-5">
        <div className="flex items-center gap-3">
          <ClubCrest className="size-12 shrink-0 ring-1 ring-amber-400/80" />
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">ES Genech · U11</p>
            <h2 id="mid-season-title" className="text-lg font-black sm:text-xl">Focus mi-saison</h2>
            <p className="text-xs font-semibold text-white/70">
              Septembre → décembre 2026 · données au {formatReportDate(report.dataUntil)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void exportPdf()}
          disabled={exporting}
          className="mt-3 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-amber-300/50 bg-amber-300 px-3 text-xs font-black text-[#172554] shadow-md transition hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-70"
        >
          <Download aria-hidden="true" className="size-4" />
          {exporting ? 'Préparation du PDF…' : 'Télécharger le focus PDF'}
        </button>
        {exportError && <p role="alert" className="mt-2 text-xs font-bold text-rose-200">{exportError}</p>}
      </header>

      <div className="flex flex-col gap-4 p-3.5 sm:gap-5 sm:p-5">
        <p className="rounded-2xl border border-[#d4af37]/40 bg-amber-50/60 px-3 py-2.5 text-xs font-semibold text-[#172554] dark:bg-amber-300/10 dark:text-amber-100">
          L’assiduité et la cohésion de tout le groupe. Aucun résultat sportif et aucun nom d’enfant : ce bilan peut être partagé avec les familles.
        </p>

        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {keyFigures.map(({ label, value, detail, icon: Icon }) => (
            <div key={label} className="flex min-h-[96px] flex-col justify-between rounded-2xl border border-border/70 bg-gradient-to-br from-muted/70 to-muted/30 p-3">
              <dt className="flex items-center gap-1.5 text-[11px] font-semibold leading-tight text-muted-foreground">
                <Icon aria-hidden="true" className="size-3.5 shrink-0 text-[#b8860b] dark:text-amber-300" />
                {label}
              </dt>
              <dd>
                <span className="block font-mono text-2xl font-black tabular-nums tracking-tight text-foreground">{value}</span>
                <span className="block text-[11px] text-muted-foreground">{detail}</span>
              </dd>
            </div>
          ))}
        </dl>

        <div className="rounded-2xl border border-border/70 bg-muted/30 p-3 sm:p-4">
          <h3 className="mb-3 text-sm font-extrabold text-foreground">Entraînements · présence mois par mois</h3>
          <MonthlyRateBars
            label="Taux de présence aux entraînements par mois"
            rows={training.months.map((month) => ({
              key: month.key,
              label: month.label,
              rate: month.rate,
              detail: month.sessions === 0
                ? 'Aucune séance enregistrée'
                : `${plural(month.sessions, 'séance')} · ${formatReportDecimal(month.averagePresent)} joueurs en moyenne${month.cancelled > 0 ? ` · ${plural(month.cancelled, 'annulée')}` : ''}`,
            }))}
          />
          <h4 className="mb-2 mt-5 text-xs font-extrabold text-foreground">Régularité des joueurs</h4>
          <div
            role="img"
            aria-label={levels.map(({ label, count }) => `${plural(count, 'joueur')} à ${label.toLocaleLowerCase('fr-FR')}`).join(', ')}
            className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted"
          >
            {levels.map(({ key, count, color }) => count > 0 && (
              <span key={key} className={`${color}`} style={{ width: `${(count / Math.max(1, distributionTotal)) * 100}%` }} />
            ))}
          </div>
          <ul className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
            {levels.map(({ key, label, count, color }) => (
              <li key={key} className="flex items-center gap-1.5 text-xs">
                <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${color}`} />
                <span className="font-semibold text-muted-foreground">{label}</span>
                <span className="ml-auto font-mono font-black text-foreground sm:ml-1">{plural(count, 'joueur')}</span>
              </li>
            ))}
          </ul>
          {distribution.noData > 0 && (
            <p className="mt-2 text-[11px] text-muted-foreground">{plural(distribution.noData, 'joueur')} sans présence enregistrée.</p>
          )}
        </div>

        <div className="rounded-2xl border border-border/70 bg-muted/30 p-3 sm:p-4">
          <h3 className="text-sm font-extrabold text-foreground">Matchs · présents journée par journée</h3>
          <dl className="mt-3 grid grid-cols-3 gap-2">
            {[
              { label: 'Présents en moyenne', value: `${formatReportDecimal(matches.averagePresent)} / ${report.rosterSize}` },
              { label: 'Effectif complet', value: matches.daysWithNeed > 0 ? `${matches.completeDays} / ${matches.daysWithNeed}` : '—' },
              { label: 'Plus forte mobilisation', value: matches.bestDay ? `${matches.bestDay.present} · ${formatReportDayMonth(matches.bestDay.date)}` : '—' },
            ].map(({ label, value }) => (
              <div key={label} className="rounded-xl border border-border/70 bg-card p-2.5">
                <dt className="text-[10px] font-semibold leading-tight text-muted-foreground">{label}</dt>
                <dd className="mt-1 font-mono text-base font-black tabular-nums text-foreground sm:text-lg">{value}</dd>
              </div>
            ))}
          </dl>
          {matches.days.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Aucune journée de match enregistrée sur la période.</p>
          ) : (
            <>
              <ul aria-hidden="true" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold text-muted-foreground">
                <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[#1e3a8a] dark:bg-amber-300" />Présents</li>
                <li className="flex items-center gap-1.5"><span className="h-0.5 w-3 rounded-full bg-[#b8860b] dark:bg-white" />Joueurs nécessaires (11 par équipe en championnat, 12 en amical)</li>
              </ul>
              <div
                role="img"
                aria-label={matches.days.map((day) => `${formatReportShortDate(day.date)} : ${day.present} présents sur ${report.rosterSize}${day.needed === null ? '' : `, ${day.needed} nécessaires`}`).join(' ; ')}
                className="mt-2"
              >
                <div className="flex h-44 items-end gap-1 border-b border-border pt-5 sm:gap-2">
                  {matches.days.map((day) => {
                    const scale = (value: number) => `${(Math.min(value, report.rosterSize) / Math.max(1, report.rosterSize)) * 100}%`
                    const labelLevel = Math.max(day.present, day.needed ?? 0)
                    return (
                      <div
                        key={day.date}
                        title={[formatReportShortDate(day.date), describeMatchDayTeams(day), `${day.present} présents · ${day.absent} absents`, describeMatchDayNeed(day), describeMatchDayCoverage(day)].filter(Boolean).join(' · ')}
                        className="relative flex h-full flex-1 justify-center"
                      >
                        <span className="absolute bottom-0 w-full max-w-7 rounded-t-md bg-[#1e3a8a] dark:bg-amber-300" style={{ height: scale(day.present) }} />
                        {day.needed !== null && (
                          <span className="absolute h-0.5 w-[calc(100%+4px)] max-w-9 rounded-full bg-[#b8860b] dark:bg-white" style={{ bottom: scale(day.needed) }} />
                        )}
                        <span className="absolute font-mono text-[10px] font-black tabular-nums text-foreground sm:text-xs" style={{ bottom: `calc(${scale(labelLevel)} + 3px)` }}>
                          {day.present}
                        </span>
                      </div>
                    )
                  })}
                </div>
                <div className="mt-1 flex gap-1 sm:gap-2">
                  {matches.days.map((day) => (
                    <span key={day.date} className="flex-1 text-center text-[9px] text-muted-foreground sm:text-[10px]">{formatReportDayMonth(day.date)}</span>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="rounded-2xl border border-border/70 bg-muted/30 p-3 sm:p-4">
          <h3 className="text-sm font-extrabold text-foreground">Équité des convocations · suivi IRE</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            IRE = taux de convocation ÷ taux de présence aux entraînements. Entre 0,90 et 1,10, l’équilibre est respecté.
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ireLevels.map(({ key, label, count, color }) => (
              <div key={key} className="rounded-xl border border-border/70 bg-card p-2.5">
                <dt className="flex items-center gap-1.5 text-[10px] font-semibold leading-tight text-muted-foreground">
                  <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${color}`} />
                  {label}
                </dt>
                <dd className="mt-1 font-mono text-lg font-black tabular-nums text-foreground">{plural(count, 'joueur')}</dd>
              </div>
            ))}
            <div className="rounded-xl border border-border/70 bg-card p-2.5">
              <dt className="text-[10px] font-semibold leading-tight text-muted-foreground">IRE moyen du groupe</dt>
              <dd className="mt-1 font-mono text-lg font-black tabular-nums text-foreground">{formatReportIre(ire.average)}</dd>
            </div>
          </dl>
          {ireMeasured > 0 && (
            <div aria-hidden="true" className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted">
              {ireLevels.map(({ key, count, color }) => count > 0 && (
                <span key={key} className={color} style={{ width: `${(count / ireMeasured) * 100}%` }} />
              ))}
            </div>
          )}
          {ire.none > 0 && (
            <p className="mt-2 text-[11px] text-muted-foreground">{plural(ire.none, 'joueur')} sans IRE (pas encore assez de données).</p>
          )}
        </div>

        <div className="rounded-2xl border border-border/70 bg-muted/30 p-3 sm:p-4">
          <h3 className="mb-3 text-sm font-extrabold text-foreground">Moments de cohésion</h3>
          {cohesion.moments.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun moment de cohésion enregistré sur la période.</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {cohesion.moments.map((moment) => (
                <li key={moment.date} className="flex items-center gap-3 rounded-xl border border-l-4 border-border/70 border-l-[#d4af37] bg-card px-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-black text-foreground">{moment.title}</span>
                    <span className="block text-[11px] first-letter:uppercase text-muted-foreground">{formatReportDate(moment.date, true)}</span>
                    {moment.location && (
                      <span className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                        <MapPin aria-hidden="true" className="size-3 shrink-0" />
                        {moment.location}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-right">
                    {moment.upcoming ? (
                      <>
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-300/20 dark:text-amber-200">À venir</span>
                        {moment.registeredCount !== null && (
                          <span className="mt-1 block text-[11px] text-muted-foreground">
                            <span className="font-mono font-black tabular-nums text-foreground">{moment.registeredCount}</span> inscrits
                          </span>
                        )}
                      </>
                    ) : moment.presentCount === null ? (
                      <span className="text-[11px] text-muted-foreground">Présences non saisies</span>
                    ) : (
                      <>
                        <span className="block font-mono text-lg font-black tabular-nums text-foreground">{moment.presentCount}</span>
                        <span className="block text-[11px] text-muted-foreground">enfants · {formatReportPercent(moment.rate)}</span>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Entraînements : présents ÷ (présents + absences justifiées + injustifiées). Les blessés, les exemptés et les séances annulées ne sont pas comptés.
          Matchs : un joueur « Convoqué » compte comme présent, un « Convoqué absent » comme absent ; pas d’effectif fixe en tournoi. Effectif : {plural(report.rosterSize, 'joueur')}.
        </p>
      </div>
    </section>
  )
}

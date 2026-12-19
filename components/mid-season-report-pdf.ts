import {
  describeMatchDayCoverage,
  describeMatchDayNeed,
  describeMatchDayTeams,
  formatReportDate,
  formatReportShortDate,
  formatReportDecimal,
  formatReportPercent,
  type MidSeasonReport,
} from '@/lib/mid-season-report'

type Rgb = readonly [number, number, number]

const BLUE: Rgb = [23, 37, 84]
const BLUE_SOFT: Rgb = [37, 58, 120]
const GOLD: Rgb = [212, 175, 55]
const GOLD_LIGHT: Rgb = [244, 206, 72]
const WHITE: Rgb = [255, 255, 255]
const MUTED: Rgb = [203, 213, 225]
const MATCH_DAYS_PER_PAGE = 12

const capitalize = (value: string) => value.charAt(0).toLocaleUpperCase('fr-FR') + value.slice(1)

async function loadLogo() {
  try {
    const response = await fetch('/images/logo-esg.png')
    if (!response.ok) return null
    const blob = await response.blob()
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error('Logo illisible'))
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

export async function exportMidSeasonReportPdf(report: MidSeasonReport) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const logo = await loadLogo()
  const matchPages: MidSeasonReport['matches']['days'][] = []
  for (let index = 0; index < report.matches.days.length; index += MATCH_DAYS_PER_PAGE) {
    matchPages.push(report.matches.days.slice(index, index + MATCH_DAYS_PER_PAGE))
  }
  if (matchPages.length === 0) matchPages.push([])
  const pageCount = 4 + matchPages.length
  const period = `De septembre à décembre 2026 · données au ${formatReportDate(report.dataUntil)}`

  const text = (value: string | string[], x: number, y: number, size: number, color: Rgb = WHITE, options: { bold?: boolean; align?: 'left' | 'center' | 'right' } = {}) => {
    doc.setFont('helvetica', options.bold === false ? 'normal' : 'bold')
    doc.setFontSize(size)
    doc.setTextColor(...color)
    doc.text(value, x, y, options.align ? { align: options.align } : undefined)
  }

  const addLogo = (x: number, y: number, size: number) => {
    if (logo) doc.addImage(logo, 'PNG', x, y, size, size)
  }

  const addPage = (title: string, subtitle: string, pageNumber: number) => {
    doc.addPage()
    doc.setFillColor(...GOLD)
    doc.rect(0, 0, 104, 210, 'F')
    doc.setFillColor(...BLUE)
    doc.rect(104, 0, 193, 210, 'F')
    addLogo(18, 58, 68)
    text('ES GENECH', 52, 145, 12, BLUE, { align: 'center' })
    text('Toujours ensemble, allez l’ESG', 52, 153, 9, BLUE, { align: 'center' })
    text(title, 118, 22, 20)
    text(subtitle, 118, 29, 11, GOLD_LIGHT)
    text(`ES GENECH · U11 · Focus mi-saison · ${pageNumber}/${pageCount}`, 286, 202, 8, GOLD_LIGHT, { align: 'right' })
  }

  const sectionTitle = (title: string, y: number) => {
    text(title, 118, y, 13, GOLD_LIGHT)
    doc.setDrawColor(...GOLD_LIGHT)
    doc.setLineWidth(1)
    doc.line(118, y + 3, 286, y + 3)
  }

  const card = (x: number, y: number, w: number, h: number, label: string, value: string, detail = '') => {
    doc.setFillColor(...WHITE)
    doc.setDrawColor(...GOLD)
    doc.setLineWidth(0.8)
    doc.roundedRect(x, y, w, h, 4, 4, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...BLUE)
    doc.text(doc.splitTextToSize(label, w - 8), x + 4, y + 7)
    text(value, x + 4, y + h - (detail ? 9 : 5), 20, BLUE)
    if (detail) text(detail, x + 4, y + h - 3.5, 7, BLUE_SOFT, { bold: false })
  }

  const note = (value: string, y: number) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...MUTED)
    doc.text(doc.splitTextToSize(value, 168), 118, y)
  }

  /** Une barre horizontale par mois : le taux en or, le détail écrit à côté. */
  const monthlyBars = (rows: { label: string; rate: number | null; detail: string }[], top: number) => {
    const barLeft = 146
    const barWidth = 100
    rows.forEach((row, index) => {
      const y = top + index * 17
      text(row.label, 118, y + 5, 10)
      doc.setFillColor(...BLUE_SOFT)
      doc.roundedRect(barLeft, y, barWidth, 7, 1.5, 1.5, 'F')
      if (row.rate !== null && row.rate > 0) {
        doc.setFillColor(...GOLD_LIGHT)
        doc.roundedRect(barLeft, y, Math.max(3, (row.rate / 100) * barWidth), 7, 1.5, 1.5, 'F')
      }
      text(formatReportPercent(row.rate), barLeft + barWidth + 4, y + 5.5, 12)
      text(row.detail, barLeft, y + 12, 7.5, MUTED, { bold: false })
    })
  }

  // Page 1 — couverture
  doc.setFillColor(...GOLD)
  doc.rect(0, 0, 148.5, 210, 'F')
  doc.setFillColor(...BLUE)
  doc.rect(148.5, 0, 148.5, 210, 'F')
  addLogo(40, 55, 68)
  text('ES GENECH', 74, 140, 14, BLUE, { align: 'center' })
  text('Toujours ensemble, allez l’ESG', 74, 148, 10, BLUE, { align: 'center' })
  text('Focus', 164, 72, 30, GOLD_LIGHT)
  text('mi-saison', 164, 88, 30, GOLD_LIGHT)
  text('U11', 164, 104, 30, GOLD_LIGHT)
  text('Assiduité et cohésion du groupe', 164, 120, 13)
  text('Septembre à décembre 2026', 164, 128, 11, GOLD_LIGHT, { bold: false })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(...MUTED)
  doc.text(doc.splitTextToSize('Un regard sur l’engagement de tout le groupe : présence aux entraînements, aux matchs et aux moments partagés. Aucun résultat sportif, aucun classement d’enfants.', 115), 164, 145)

  // Page 2 — l’essentiel
  addPage('L’essentiel', period, 2)
  sectionTitle('Le groupe en chiffres', 38)
  const { training, matches, cohesion } = report
  card(118, 46, 52, 34, 'Présence aux entraînements', formatReportPercent(training.rate), `${training.sessions} séances réalisées`)
  card(176, 46, 52, 34, 'Joueurs par séance', formatReportDecimal(training.averagePresent), 'en moyenne')
  card(234, 46, 52, 34, 'Absences prévenues', formatReportPercent(training.notifiedAbsenceRate), 'sur l’ensemble des absences')
  card(118, 88, 52, 34, 'Présents par journée de match', `${formatReportDecimal(matches.averagePresent)} / ${report.rosterSize}`, `${formatReportDecimal(matches.averageAbsent)} absents en moyenne`)
  card(176, 88, 52, 34, 'Ont joué au moins un match', `${matches.playersWhoPlayed} / ${report.rosterSize}`, 'joueurs du groupe')
  card(234, 88, 52, 34, 'Moments de cohésion', `${cohesion.held}`, cohesion.averageRate === null ? '' : `${formatReportPercent(cohesion.averageRate)} du groupe en moyenne`)
  sectionTitle('Régularité aux entraînements', 136)
  const { distribution } = training
  card(118, 144, 52, 34, '80 % de présence et plus', `${distribution.high}`, 'joueurs')
  card(176, 144, 52, 34, 'Entre 60 et 79 %', `${distribution.medium}`, 'joueurs')
  card(234, 144, 52, 34, 'Moins de 60 %', `${distribution.low}`, 'joueurs')
  note(`Effectif : ${report.rosterSize} joueurs.${distribution.noData > 0 ? ` ${distribution.noData} sans présence enregistrée.` : ''}`, 188)

  // Page 3 — entraînements
  addPage('Entraînements', 'Taux de présence mois par mois', 3)
  sectionTitle('Présence par mois', 38)
  monthlyBars(training.months.map((month) => ({
    label: month.label,
    rate: month.rate,
    detail: month.sessions === 0
      ? 'Aucune séance enregistrée'
      : `${month.sessions} séance${month.sessions > 1 ? 's' : ''} · ${formatReportDecimal(month.averagePresent)} joueurs en moyenne${month.cancelled > 0 ? ` · ${month.cancelled} annulée${month.cancelled > 1 ? 's' : ''}` : ''}`,
  })), 48)
  note('Calcul : présents ÷ (présents + absences justifiées + absences injustifiées). Les blessés, les exemptés et les séances annulées ne sont pas comptés.', 186)

  // Pages matchs — une ligne par journée : présents et absents sur l’effectif, repère du besoin
  matchPages.forEach((days, pageIndex) => {
    addPage(pageIndex === 0 ? 'Matchs' : 'Matchs (suite)', `Présents et absents sur ${report.rosterSize} joueurs · 11 par équipe en championnat, 12 en amical`, 4 + pageIndex)
    sectionTitle('Journée par journée', 38)
    if (days.length === 0) {
      text('Aucune journée de match enregistrée sur la période.', 118, 52, 10, WHITE, { bold: false })
      return
    }
    // Légende
    doc.setFillColor(...GOLD_LIGHT)
    doc.rect(146, 44.5, 4, 3, 'F')
    text('Présents', 151, 47, 7.5, WHITE, { bold: false })
    doc.setFillColor(...BLUE_SOFT)
    doc.rect(170, 44.5, 4, 3, 'F')
    text('Absents', 175, 47, 7.5, WHITE, { bold: false })
    doc.setFillColor(...WHITE)
    doc.rect(195, 43.5, 0.8, 5, 'F')
    text('Joueurs nécessaires', 198, 47, 7.5, WHITE, { bold: false })

    const barLeft = 146
    const barWidth = 110
    const roster = Math.max(1, report.rosterSize)
    days.forEach((day, index) => {
      const y = 54 + index * 11
      text(formatReportShortDate(day.date), 118, y + 4, 9)
      const presentWidth = (day.present / roster) * barWidth
      doc.setFillColor(...BLUE_SOFT)
      doc.roundedRect(barLeft, y, barWidth, 4.5, 1.2, 1.2, 'F')
      if (presentWidth > 0) {
        doc.setFillColor(...GOLD_LIGHT)
        doc.roundedRect(barLeft, y, Math.max(2.4, presentWidth), 4.5, 1.2, 1.2, 'F')
      }
      if (day.needed !== null) {
        doc.setFillColor(...WHITE)
        doc.rect(barLeft + Math.min(1, day.needed / roster) * barWidth - 0.4, y - 1.2, 0.8, 6.9, 'F')
      }
      text(`${day.present} / ${report.rosterSize}`, 286, y + 3.8, 10, WHITE, { align: 'right' })
      const detail = [describeMatchDayTeams(day), `${day.present} présents · ${day.absent} absents`, describeMatchDayNeed(day), describeMatchDayCoverage(day)].filter(Boolean).join(' · ')
      text(detail, barLeft, y + 8.5, 6.5, day.missing ? GOLD_LIGHT : MUTED, { bold: false })
    })
    if (pageIndex === matchPages.length - 1 && matches.daysWithNeed > 0) {
      note(`Effectif complet ${matches.completeDays} fois sur ${matches.daysWithNeed} journées de championnat ou d’amical. Les absents sont comptés sur tout l’effectif.`, 192)
    }
  })

  // Page 5 — cohésion
  addPage('Moments de cohésion', 'Ce que le groupe a partagé en dehors du terrain', pageCount)
  sectionTitle('Les moments partagés', 38)
  if (cohesion.moments.length === 0) {
    text('Aucun moment de cohésion enregistré sur la période.', 118, 52, 10, WHITE, { bold: false })
  }
  cohesion.moments.slice(0, 7).forEach((moment, index) => {
    const y = 46 + index * 19
    doc.setFillColor(...WHITE)
    doc.roundedRect(118, y, 168, 15, 3, 3, 'F')
    doc.setFillColor(...GOLD)
    doc.roundedRect(118, y, 3, 15, 1.5, 1.5, 'F')
    text(moment.title, 125, y + 6.5, 10, BLUE)
    text([capitalize(formatReportDate(moment.date, true)), moment.location].filter(Boolean).join(' · '), 125, y + 11.5, 7.5, BLUE_SOFT, { bold: false })
    const participation = moment.upcoming
      ? 'À venir'
      : moment.presentCount === null
        ? 'Présences non saisies'
        : `${moment.presentCount} enfants · ${formatReportPercent(moment.rate)}`
    text(participation, 282, y + 9, 10, BLUE, { align: 'right' })
  })
  if (cohesion.averagePresent !== null) {
    note(`En moyenne ${formatReportDecimal(cohesion.averagePresent)} enfants par moment de cohésion, soit ${formatReportPercent(cohesion.averageRate)} du groupe.`, 186)
  }

  doc.save('focus-mi-saison-es-genech-u11.pdf')
}

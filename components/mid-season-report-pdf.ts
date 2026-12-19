import {
  formatReportDate,
  formatReportDayMonth,
  formatReportDecimal,
  formatReportIre,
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
const PAGE_COUNT = 6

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
    text(`ES GENECH · U11 · Focus mi-saison · ${pageNumber}/${PAGE_COUNT}`, 286, 202, 8, GOLD_LIGHT, { align: 'right' })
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

  // Page 4 — matchs : trois chiffres et une colonne par journée
  addPage('Matchs', `Présents sur ${report.rosterSize} joueurs, journée par journée`, 4)
  const { bestDay } = matches
  card(118, 40, 52, 30, 'Présents en moyenne', `${formatReportDecimal(matches.averagePresent)} / ${report.rosterSize}`, `sur ${matches.matchDays} journées`)
  card(176, 40, 52, 30, 'Effectif complet', matches.daysWithNeed > 0 ? `${matches.completeDays} / ${matches.daysWithNeed}` : '—', 'journées de championnat ou d’amical')
  card(234, 40, 52, 30, 'Plus forte mobilisation', bestDay ? `${bestDay.present}` : '—', bestDay ? `le ${formatReportDate(bestDay.date)}` : '')
  if (matches.days.length === 0) {
    text('Aucune journée de match enregistrée sur la période.', 118, 92, 10, WHITE, { bold: false })
  } else {
    // Légende
    doc.setFillColor(...GOLD_LIGHT)
    doc.rect(118, 80, 4, 3, 'F')
    text('Présents', 124, 82.6, 7.5, WHITE, { bold: false })
    doc.setFillColor(...WHITE)
    doc.rect(142, 81.1, 6, 0.9, 'F')
    text('Joueurs nécessaires (11 par équipe en championnat, 12 en amical)', 150, 82.6, 7.5, WHITE, { bold: false })

    const chart = { left: 122, right: 284, top: 94, bottom: 168 }
    const roster = Math.max(1, report.rosterSize)
    const y = (value: number) => chart.bottom - (Math.min(value, roster) / roster) * (chart.bottom - chart.top)
    doc.setDrawColor(...BLUE_SOFT)
    doc.setLineWidth(0.3)
    doc.line(chart.left, chart.top, chart.right, chart.top)
    text(`${report.rosterSize} joueurs`, chart.right, chart.top - 1.5, 6.5, MUTED, { bold: false, align: 'right' })
    doc.setDrawColor(...MUTED)
    doc.line(chart.left, chart.bottom, chart.right, chart.bottom)

    const slot = (chart.right - chart.left) / matches.days.length
    const barWidth = Math.min(8, slot * 0.6)
    matches.days.forEach((day, index) => {
      const center = chart.left + slot * (index + 0.5)
      const top = y(day.present)
      if (day.present > 0) {
        doc.setFillColor(...GOLD_LIGHT)
        doc.roundedRect(center - barWidth / 2, top, barWidth, chart.bottom - top, 1, 1, 'F')
        doc.rect(center - barWidth / 2, chart.bottom - 1, barWidth, 1, 'F')
      }
      if (day.needed !== null) {
        doc.setFillColor(...WHITE)
        doc.rect(center - barWidth / 2 - 1.2, y(day.needed) - 0.45, barWidth + 2.4, 0.9, 'F')
      }
      const labelY = Math.min(top, day.needed === null ? top : y(day.needed)) - 2
      text(`${day.present}`, center, labelY, 8, WHITE, { align: 'center' })
      text(formatReportDayMonth(day.date), center, chart.bottom + 5, 6.5, MUTED, { bold: false, align: 'center' })
    })
  }
  note('Un joueur « Convoqué » compte comme présent, un « Convoqué absent » comme absent. Pas d’effectif fixe en tournoi.', 186)

  // Page 5 — équité des convocations (IRE)
  addPage('Équité des convocations', `Suivi IRE · état au ${formatReportDate(report.dataUntil)}`, 5)
  sectionTitle('Où en est le groupe', 38)
  const { ire } = report
  card(118, 46, 52, 34, 'Équilibrés (0,90 à 1,10)', `${ire.fair}`, 'joueurs')
  card(176, 46, 52, 34, 'Moins convoqués (< 0,90)', `${ire.under}`, 'joueurs')
  card(234, 46, 52, 34, 'Plus convoqués (> 1,10)', `${ire.over}`, 'joueurs')
  const measured = ire.fair + ire.under + ire.over
  if (measured > 0) {
    const segments: { label: string; value: number; color: Rgb }[] = [
      { label: 'Équilibrés', value: ire.fair, color: GOLD_LIGHT },
      { label: 'Moins convoqués', value: ire.under, color: MUTED },
      { label: 'Plus convoqués', value: ire.over, color: [120, 146, 214] },
    ]
    segments.forEach((segment, index) => {
      doc.setFillColor(...segment.color)
      doc.rect(118 + index * 40, 99.5, 3, 3, 'F')
      text(segment.label, 123 + index * 40, 102, 7.5, WHITE, { bold: false })
    })
    let x = 118
    for (const segment of segments) {
      if (segment.value === 0) continue
      const width = (segment.value / measured) * 168
      doc.setFillColor(...segment.color)
      doc.rect(x, 90, Math.max(0, width - 0.6), 6, 'F')
      x += width
    }
    text(`${Math.round((ire.fair / measured) * 100)} % des joueurs convoqués sont à l’équilibre`, 118, 112, 11)
  }
  card(118, 122, 80, 32, 'IRE moyen du groupe', formatReportIre(ire.average), 'l’équilibre parfait est 1,00')
  note([
    'IRE = taux de convocation ÷ taux de présence aux entraînements.',
    'Plus un enfant vient à l’entraînement, plus il est convoqué : entre 0,90 et 1,10, l’équilibre est respecté.',
    ire.none > 0 ? `${ire.none} joueur${ire.none > 1 ? 's' : ''} sans IRE (pas encore assez de données).` : '',
  ].filter(Boolean).join(' '), 170)

  // Page 6 — cohésion
  addPage('Moments de cohésion', 'Ce que le groupe a partagé en dehors du terrain', 6)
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
      ? moment.registeredCount === null ? 'À venir' : `À venir · ${moment.registeredCount} inscrits`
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

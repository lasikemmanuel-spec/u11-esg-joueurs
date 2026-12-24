'use client'

import { useEffect, useState } from 'react'

const TAPS = 5

function measure() {
  const viewport = window.visualViewport
  const bar = document.querySelector('nav.ios-viewport-bottom')?.getBoundingClientRect()
  const round = (value: number | undefined) => (value === undefined ? '?' : Math.round(value * 100) / 100)
  return [
    `écran ${screen.width} × ${screen.height}`,
    `fenêtre ${window.innerWidth} × ${window.innerHeight}`,
    `document ${document.documentElement.clientWidth} × ${document.documentElement.clientHeight}`,
    `vue visible ${round(viewport?.width)} × ${round(viewport?.height)}`,
    `décalage ${round(viewport?.offsetLeft)} ; ${round(viewport?.offsetTop)}`,
    `zoom ${round(viewport?.scale)}`,
    `défilement ${round(window.scrollY)} ; page ${round(viewport?.pageTop)}`,
    `correctif ${getComputedStyle(document.documentElement).getPropertyValue('--ios-viewport-gap') || 'aucun'}`,
    `barre du bas ${round(bar?.top)} à ${round(bar?.bottom)}`,
    `champ actif ${document.activeElement?.tagName ?? 'aucun'}`,
    `écran d’accueil ${window.matchMedia('(display-mode: standalone)').matches ? 'oui' : 'non'}`,
  ]
}

/**
 * Temporaire : cinq appuis rapides sur le titre « ES Genech » affichent les mesures de l'écran,
 * pour comprendre pourquoi la barre du bas reste au milieu sur certains iPhone.
 */
export function ViewportDiagnostic() {
  const [lines, setLines] = useState<string[] | null>(null)

  useEffect(() => {
    let taps: number[] = []
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('header h1')) return
      const now = Date.now()
      taps = [...taps.filter((time) => now - time < 3000), now]
      if (taps.length < TAPS) return
      taps = []
      setLines(measure())
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  if (!lines) return null

  return (
    <div role="dialog" aria-label="Mesures de l’écran" className="fixed inset-x-3 top-16 z-[200] rounded-xl border border-amber-400 bg-[#14214f] p-4 text-sm text-white shadow-2xl">
      <p className="mb-2 font-bold">Mesures de l’écran : faites une capture</p>
      <ul>{lines.map((line) => <li key={line}>{line}</li>)}</ul>
      <button type="button" onClick={() => setLines(null)} className="mt-3 min-h-11 w-full rounded-lg bg-[#f2c744] font-bold text-[#14214f]">Fermer</button>
    </div>
  )
}

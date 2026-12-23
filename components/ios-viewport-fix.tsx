'use client'

import { useEffect } from 'react'

const GAP_VARIABLE = '--ios-viewport-gap'

function isEditing() {
  const element = document.activeElement
  if (!(element instanceof HTMLElement)) return false
  return element.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName)
}

/**
 * Safari iOS 26 laisse parfois `visualViewport.offsetTop` bloqué après la fermeture du clavier :
 * tout ce qui est fixé en bas de l'écran (barre de navigation, boutons flottants) remonte alors
 * de cette valeur et flotte au milieu de la page. On publie l'écart dans une variable CSS que
 * la classe `ios-viewport-bottom` utilise pour redescendre ces éléments.
 */
export function IosViewportFix() {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return

    const root = document.documentElement
    let frame = 0

    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        // Clavier ouvert ou zoom au doigt : le décalage est légitime, on ne touche à rien.
        const legitimate = isEditing() || viewport.scale > 1.01
        const gap = legitimate ? 0 : Math.min(Math.max(viewport.offsetTop, 0), window.innerHeight / 2)
        root.style.setProperty(GAP_VARIABLE, `${Math.round(gap)}px`)
      })
    }

    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    window.addEventListener('scroll', update, { passive: true })
    document.addEventListener('focusin', update)
    document.addEventListener('focusout', update)

    return () => {
      cancelAnimationFrame(frame)
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      window.removeEventListener('scroll', update)
      document.removeEventListener('focusin', update)
      document.removeEventListener('focusout', update)
      root.style.removeProperty(GAP_VARIABLE)
    }
  }, [])

  return null
}

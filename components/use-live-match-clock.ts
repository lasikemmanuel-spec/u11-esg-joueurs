'use client'

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import {
  getLiveElapsedSeconds,
  getLivePeriodTargetSeconds,
  type LiveMatchSession,
} from '@/lib/live-match-shared'

/**
 * Chronomètre du direct : rafraîchit l'heure deux fois par seconde et, une fois le temps
 * réglementaire de la période atteint, vibre et bipe toutes les 30 secondes.
 */
export function useLiveMatchClock(
  session: LiveMatchSession | null,
  setNow: Dispatch<SetStateAction<number>>,
) {
  const [soundEnabled, setSoundEnabled] = useState(true)
  const audioContextRef = useRef<AudioContext | null>(null)
  const lastAlertKeyRef = useRef<string>('')

  const unlockAudio = useCallback(() => {
    if (typeof window === 'undefined') return
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioCtx()
    }
    if (audioContextRef.current.state === 'suspended') {
      void audioContextRef.current.resume().catch(() => undefined)
    }
  }, [])

  const triggerPeriodAlert = useCallback(() => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([250, 120, 250])
    }
    if (!soundEnabled || typeof window === 'undefined') return
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioCtx()
    }
    const ctx = audioContextRef.current
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined)
    }
    try {
      const nowTime = ctx.currentTime
      ;[0, 0.22].forEach((offset, index) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(index === 0 ? 880 : 1046.5, nowTime + offset)
        gain.gain.setValueAtTime(0.001, nowTime + offset)
        gain.gain.exponentialRampToValueAtTime(0.35, nowTime + offset + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.001, nowTime + offset + 0.17)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(nowTime + offset)
        osc.stop(nowTime + offset + 0.18)
      })
    } catch {
      // Ignorer si l'audio est bloqué par le navigateur
    }
  }, [soundEnabled])

  useEffect(() => {
    if (!session?.runningSince || session.phase === 'finished') {
      lastAlertKeyRef.current = ''
      return
    }
    const tick = () => {
      const currentNow = Date.now()
      const elapsed = getLiveElapsedSeconds(session, currentNow)
      setNow(currentNow)
      const target = getLivePeriodTargetSeconds(session)
      if (target !== null && elapsed >= target) {
        const alertSlot = Math.floor((elapsed - target) / 30)
        const alertKey = `${session.phase}:${alertSlot}`
        if (lastAlertKeyRef.current !== alertKey) {
          lastAlertKeyRef.current = alertKey
          triggerPeriodAlert()
        }
      }
    }
    tick()
    const timer = window.setInterval(tick, 500)
    return () => window.clearInterval(timer)
  }, [session, triggerPeriodAlert])

  return { soundEnabled, setSoundEnabled, unlockAudio }
}

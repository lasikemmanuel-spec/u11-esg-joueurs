'use client'

import { useState } from 'react'
import { Settings2 } from 'lucide-react'
import { LiveMatchFormatSettings } from '@/components/live-match-format-settings'
import type { useLiveMatchSession } from '@/components/use-live-match-session'
import { getLiveMatchFormatLabel, isLiveMatchSettings, type LiveMatchSettings } from '@/lib/live-match-settings'
import type { LiveMatchFormat } from '@/lib/live-match-shared'

type LiveSessionState = ReturnType<typeof useLiveMatchSession>

/**
 * Avant le coup d'envoi d'un match du calendrier : choix du format parmi les trois formats
 * du club, et réglage de ces formats.
 */
export function LiveMatchFormatPicker({ live, currentFormat }: { live: LiveSessionState; currentFormat: LiveMatchFormat }) {
  const { session, setSession, saving, offlineNotice, liveMatchSettings, selectedFormatId, localReadyFormatRef } = live
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsSaving, setSettingsSaving] = useState(false)

  const selectFormat = (formatId: string) => {
    if (!session) return
    const format = liveMatchSettings.formats.find((item) => item.id === formatId)
    if (!format) return
    localReadyFormatRef.current = true
    live.setSelectedFormatId(format.id)
    setSession({ ...session, format: { periods: format.periods, minutesPerPeriod: format.minutesPerPeriod } })
  }

  /** Enregistre les formats du club ; le format choisi pour ce match suit sa nouvelle définition. */
  const saveSettings = async (settings: LiveMatchSettings) => {
    setSettingsSaving(true)
    try {
      const response = await fetch('/api/educators/live-match/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings }),
      })
      const result = await response.json() as { error?: string; settings?: unknown }
      if (!response.ok) throw new Error(result.error ?? 'Impossible d’enregistrer les formats.')
      if (!isLiveMatchSettings(result.settings)) throw new Error('Les formats enregistrés sont invalides.')
      live.setLiveMatchSettings(result.settings)
      if (session?.phase === 'ready' && selectedFormatId) {
        const selectedFormat = result.settings.formats.find((format) => format.id === selectedFormatId)
        if (selectedFormat) {
          setSession({ ...session, format: { periods: selectedFormat.periods, minutesPerPeriod: selectedFormat.minutesPerPeriod } })
        }
      }
      setSettingsOpen(false)
    } finally {
      setSettingsSaving(false)
    }
  }

  return (
    <>
      <div className="mx-auto mt-3 flex max-w-xl flex-wrap items-end justify-center gap-2 text-left">
        <label className="min-w-52 flex-1 text-xs font-bold text-white/75">
          Format de ce match
          <select
            value={selectedFormatId}
            disabled={saving || settingsSaving}
            onChange={(event) => selectFormat(event.target.value)}
            className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#101c41] px-3 text-sm text-white"
          >
            {!selectedFormatId && <option value="">Format actuel · {getLiveMatchFormatLabel(currentFormat)}</option>}
            {liveMatchSettings.formats.map((format) => (
              <option key={format.id} value={format.id}>{getLiveMatchFormatLabel(format)}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={saving || settingsSaving || offlineNotice}
          onClick={() => setSettingsOpen((open) => !open)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-bold disabled:opacity-40"
        >
          <Settings2 aria-hidden="true" className="size-4" />
          Régler les formats
        </button>
      </div>
      {settingsOpen && (
        <LiveMatchFormatSettings
          settings={liveMatchSettings}
          saving={settingsSaving}
          onCancel={() => setSettingsOpen(false)}
          onSave={saveSettings}
        />
      )}
    </>
  )
}

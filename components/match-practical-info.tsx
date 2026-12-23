import { Clock3, Map as GoogleMapIcon, MapPin, Navigation, Shirt } from 'lucide-react'
import { MatchFamilyMessage } from '@/components/match-family-message'
import { getVenueMapLinks } from '@/lib/match-calendar'
import type { MatchSheetEntry } from '@/lib/match-results'

/** Infos pratiques d'un match déplié : rendez-vous, message aux familles et adresse du stade. */
export function MatchPracticalInfo({
  match,
  date,
  canManage,
  calledPlayerNames,
  onOpenLineup,
}: {
  match: MatchSheetEntry
  date: string
  canManage: boolean
  calledPlayerNames: string[]
  onOpenLineup: () => void
}) {
  const address = match.venueAddress?.trim()
  return (
    <div className="space-y-3 border-b border-[#172554]/10 bg-gradient-to-b from-white/80 to-[#eef2ff]/70 px-3 py-3 sm:px-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#172554]/65">
          Infos pratiques
        </p>
        {canManage && (
          <button
            type="button"
            onClick={onOpenLineup}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#172554]/15 bg-white px-2.5 text-[11px] font-black text-[#172554] shadow-sm transition hover:bg-[#eef2ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
          >
            <Shirt aria-hidden="true" className="size-4" />
            Composition
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
        {match.meetingTime && (
          <span className="inline-flex min-h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[#d4af37]/60 bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-950 sm:w-auto">
            <Clock3 aria-hidden="true" className="size-3.5" />
            <span>RDV stade</span>
            <span className="font-black tabular-nums">{match.meetingTime}</span>
          </span>
        )}
        {canManage && (
          <MatchFamilyMessage
            match={match}
            date={date}
            calledPlayerNames={calledPlayerNames}
            className="col-span-2 w-full sm:w-auto"
          />
        )}
        {address && <MatchVenueAddress address={address} />}
      </div>
    </div>
  )
}

function MatchVenueAddress({ address }: { address: string }) {
  const links = getVenueMapLinks(address)
  return (
    <div className="col-span-2 flex min-w-0 basis-full flex-col gap-2 rounded-xl border border-[#172554]/10 bg-white/70 px-2.5 py-1.5 sm:flex-1 sm:flex-row sm:items-center">
      <div className="flex min-w-0 items-center gap-2 sm:flex-1">
        <MapPin aria-hidden="true" className="size-4 shrink-0 text-[#172554]" />
        <span className="min-w-0 flex-1 break-words text-xs font-semibold text-[#172554]">{address}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <a
          href={links.google}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Ouvrir l’adresse dans Google Maps"
          title="Google Maps"
          className="grid size-8 place-items-center rounded-lg bg-[#4285F4] text-white shadow-sm transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#172554]"
        >
          <GoogleMapIcon aria-hidden="true" className="size-4" />
        </a>
        <a
          href={links.waze}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Ouvrir l’adresse dans Waze"
          title="Waze"
          className="grid size-8 place-items-center rounded-lg bg-[#33CCFF] text-[#10213f] shadow-sm transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#172554]"
        >
          <Navigation aria-hidden="true" className="size-4" />
        </a>
        <a
          href={links.apple}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Ouvrir l’adresse dans Plans"
          title="Plans"
          className="grid size-8 place-items-center rounded-lg bg-[#172554] text-white shadow-sm transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
        >
          <MapPin aria-hidden="true" className="size-4" />
        </a>
      </div>
    </div>
  )
}

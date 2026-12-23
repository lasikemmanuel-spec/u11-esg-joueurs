import { Award, ChevronDown, ChevronRight, ChevronUp } from 'lucide-react'
import { EducatorPlayerCard } from '@/components/educator-player-card'
import type { RosterPlayerList } from '@/components/use-roster-player-list'
import type { EducatorPlayer, PlayerPhones } from '@/lib/educator-roster'

const FILTER_BASE = 'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition sm:min-h-9'
const FILTER_ACTIVE = 'border-[#172554] bg-[#172554] text-white shadow-sm'
const FILTER_IDLE = 'border-accent/50 bg-card text-muted-foreground hover:border-primary/40 hover:text-primary'

/** Onglet Joueurs hors recherche : filtres par poste, fiches dépliables et bouton flottant « Tout replier ». */
export function RosterPlayerBrowser({
  list,
  phones,
  isAdmin,
  requestPending,
  copiedLicense,
  onEditPhones,
  onCopyLicense,
}: {
  list: RosterPlayerList
  phones: Record<number, PlayerPhones>
  isAdmin: boolean
  requestPending: boolean
  copiedLicense: string | null
  onEditPhones: (player: EducatorPlayer) => void
  onCopyLicense: (licenseNumber: string) => void
}) {
  const expandLabel = list.allVisibleExpanded ? 'Replier toutes les fiches' : 'Déplier toutes les fiches'
  return (
    <>
      <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div className="relative w-full min-w-0 sm:flex-1">
          <nav ref={list.positionFiltersRef} aria-label="Filtrer les joueurs par poste" className="flex w-full min-w-0 gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              aria-pressed={list.selectedPosition === null}
              onClick={() => list.selectPosition(null)}
              className={`${FILTER_BASE} ${list.selectedPosition === null ? FILTER_ACTIVE : FILTER_IDLE}`}
            >
              Tous <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-blue-950">{list.matchingPlayers.length}</span>
            </button>
            {list.groups.map(([position, players]) => (
              <button
                key={position}
                type="button"
                aria-pressed={list.selectedPosition === position}
                onClick={() => list.selectPosition(position)}
                className={`${FILTER_BASE} ${list.selectedPosition === position ? FILTER_ACTIVE : FILTER_IDLE}`}
              >
                {position} <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-blue-950">{players.length}</span>
              </button>
            ))}
          </nav>
          {list.hasMorePositions && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 flex items-center bg-gradient-to-l from-background via-background/95 to-transparent pl-4 pr-1 text-muted-foreground">
              <ChevronRight className="size-4" />
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {list.visiblePlayers.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (list.allVisibleExpanded) list.collapseAll()
                else list.expandAllVisible()
              }}
              aria-label={expandLabel}
              title={expandLabel}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-accent/50 bg-card px-3 text-xs font-bold text-primary shadow-sm transition hover:bg-primary/10"
            >
              {list.allVisibleExpanded ? <ChevronUp aria-hidden="true" className="size-3.5" /> : <ChevronDown aria-hidden="true" className="size-3.5" />}
              {list.allVisibleExpanded ? 'Tout replier' : 'Tout déplier'}
            </button>
          )}
          <div className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-accent/40 bg-card px-3 text-xs font-semibold">
            <Award aria-hidden="true" className="size-3.5 text-amber-600 dark:text-amber-400" />
            <span><strong className="text-amber-700 dark:text-amber-300">{list.missingLicenseCount}</strong> sans licence</span>
          </div>
        </div>
      </div>

      {list.groups.length === 0 ? (
        <p className="rounded-xl border border-accent/40 bg-card p-5 text-center text-sm text-muted-foreground">
          Aucun joueur ne correspond à votre recherche.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {list.visiblePlayers.map((player) => (
            <EducatorPlayerCard
              key={player.number}
              player={player}
              phone={phones[player.number]}
              isAdmin={isAdmin}
              requestPending={requestPending}
              copied={Boolean(player.licenseNumber && copiedLicense === player.licenseNumber)}
              expanded={list.isExpanded(player.number)}
              onEditPhones={() => onEditPhones(player)}
              onCopyLicense={onCopyLicense}
              onExpandedChange={(open) => list.setExpanded(player.number, open)}
            />
          ))}
        </div>
      )}

      {list.hasExpandedVisible && (
        <div className="ios-viewport-bottom pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center sm:hidden">
          <button
            type="button"
            onClick={list.collapseAll}
            aria-label="Replier toutes les fiches ouvertes"
            title="Replier toutes les fiches ouvertes"
            className="pointer-events-auto inline-flex min-h-10 items-center gap-1.5 rounded-full border border-accent bg-primary px-4 text-xs font-bold text-primary-foreground shadow-lg"
          >
            <ChevronUp aria-hidden="true" className="size-4" />
            Tout replier
          </button>
        </div>
      )}
    </>
  )
}

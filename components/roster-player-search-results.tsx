import { Pencil } from 'lucide-react'
import type { ParentKey } from '@/components/educator-roster-dialogs'
import { ParentAvatar } from '@/components/parent-avatar'
import { PhoneActionButtons } from '@/components/phone-action-buttons'
import type { EducatorPlayer, PlayerPhones } from '@/lib/educator-roster'

/** Joueurs trouvés par la recherche, avec les téléphones des parents à portée de main. */
export function RosterPlayerSearchResults({
  players,
  phones,
  isAdmin,
  requestPending,
  onEditPhones,
}: {
  players: EducatorPlayer[]
  phones: Record<number, PlayerPhones>
  isAdmin: boolean
  requestPending: boolean
  onEditPhones: (player: EducatorPlayer) => void
}) {
  return (
    <>
      <h2 className="font-bold text-primary">
        Résultats joueurs <span className="font-normal text-muted-foreground">({players.length})</span>
      </h2>
      {players.length === 0 ? (
        <p className="rounded-xl border border-accent/40 bg-card p-5 text-center text-sm text-muted-foreground">
          Aucun joueur ne correspond à votre recherche.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
          {players.map((player) => (
            <SearchResultCard
              key={player.number}
              player={player}
              phone={phones[player.number]}
              isAdmin={isAdmin}
              requestPending={requestPending}
              onEditPhones={() => onEditPhones(player)}
            />
          ))}
        </ul>
      )}
    </>
  )
}

function SearchResultCard({
  player,
  phone,
  isAdmin,
  requestPending,
  onEditPhones,
}: {
  player: EducatorPlayer
  phone: PlayerPhones | undefined
  isAdmin: boolean
  requestPending: boolean
  onEditPhones: () => void
}) {
  return (
    <li className="rounded-2xl border-2 border-[#172554]/15 bg-card p-4 shadow-sm transition-all hover:border-[#172554]/40 hover:shadow-md sm:p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            title={`N°${player.number}`}
            className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#172554] text-xs font-black text-amber-300 ring-2 ring-amber-400/50 shadow-sm"
          >
            {player.number}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-base font-bold text-foreground">
                {player.firstName}
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={onEditPhones}
                  disabled={requestPending}
                  aria-label={`Modifier les téléphones de ${player.firstName}`}
                  title="Modifier les numéros"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-accent/40 bg-card text-muted-foreground transition hover:bg-accent/40 hover:text-foreground disabled:opacity-50 sm:size-7 sm:rounded-md"
                >
                  <Pencil aria-hidden="true" className="size-4 sm:size-3" />
                </button>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span>Poste : <strong className="text-foreground">{player.position ?? 'Non renseigné'}</strong></span>
              <span>·</span>
              <span>Licence : <span className="font-mono font-medium">{player.licenseNumber ?? 'non renseignée'}</span></span>
            </div>
          </div>
        </div>
      </div>
      <div className="mt-4 flex flex-col items-stretch gap-2 rounded-xl border border-accent/40 bg-muted/40 p-3 sm:mt-3 sm:p-2">
        <ParentContact parent="father" phone={phone?.fatherPhone ?? ''} playerName={player.firstName} />
        <ParentContact parent="mother" phone={phone?.motherPhone ?? ''} playerName={player.firstName} />
        {phone?.legacyPhone && (
          <div className="inline-flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Autre contact</span>
            <PhoneActionButtons
              phone={phone.legacyPhone}
              label="l’autre contact"
              playerName={player.firstName}
            />
          </div>
        )}
      </div>
    </li>
  )
}

function ParentContact({ parent, phone, playerName }: { parent: ParentKey; phone: string; playerName: string }) {
  if (!phone) return null
  const label = parent === 'father' ? 'Papa' : 'Maman'
  return (
    <div className="grid w-full min-w-0 grid-cols-1 items-start gap-1.5 md:grid-cols-[4.5rem_minmax(0,1fr)] md:items-center md:gap-2">
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <ParentAvatar parent={parent} />
        {label}
      </span>
      <PhoneActionButtons phone={phone} label={label} playerName={playerName} />
    </div>
  )
}

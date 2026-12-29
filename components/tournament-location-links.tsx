import { Map as GoogleMapIcon, MapPin, Navigation } from 'lucide-react'

const LINK_BASE = 'grid size-7 sm:size-8 place-items-center rounded-lg shadow-sm transition focus-visible:outline-none focus-visible:ring-2'

/** Lieu du tournoi avec les liens Google Maps, Waze et Plans. */
export function TournamentLocationLinks({ location }: { location: string }) {
  const query = encodeURIComponent(location).replace(/%20/g, '+')
  const links = [
    {
      href: `https://maps.google.com/?q=${query}`,
      app: 'Google Maps',
      className: 'bg-[#4285F4] text-white hover:brightness-110 focus-visible:ring-[#172554]',
      icon: <GoogleMapIcon aria-hidden="true" className="size-3.5 sm:size-4" />,
    },
    {
      href: `https://waze.com/ul?q=${query}`,
      app: 'Waze',
      className: 'bg-[#33CCFF] text-[#10213f] hover:brightness-105 focus-visible:ring-[#172554]',
      icon: <Navigation aria-hidden="true" className="size-3.5 sm:size-4" />,
    },
    {
      href: `https://maps.apple.com/?q=${query}`,
      app: 'Plans',
      className: 'bg-[#172554] text-white hover:brightness-110 focus-visible:ring-[#d4af37]',
      icon: <MapPin aria-hidden="true" className="size-3.5 sm:size-4" />,
    },
  ]

  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5 text-foreground">
      <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
      <span className="break-words">{location}</span>
      <span className="ml-1 inline-flex shrink-0 items-center gap-1">
        {links.map((link) => (
          <a
            key={link.app}
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Ouvrir ${location} dans ${link.app}`}
            title={link.app}
            className={`${LINK_BASE} ${link.className}`}
          >
            {link.icon}
          </a>
        ))}
      </span>
    </span>
  )
}

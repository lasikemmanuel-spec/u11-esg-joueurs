export function getWeatherLocationQueries(location: string) {
  const trimmedLocation = location.trim()
  if (!trimmedLocation) return []

  const postalCity = trimmedLocation
    .match(/\b\d{5}\s+(.+?)(?=,|;|\||\s+[-–—]\s+|$)/)?.[1]
    ?.trim()
  const locationParts = trimmedLocation
    .split(/[,;|]|\s+[-–—]\s+/)
    .map((part) => part.trim())
    .filter(Boolean)
  const trailingLocation = locationParts.at(-1)
  const clubLocation = trimmedLocation.replace(
    /\s+(?:AS|ES|US|FC|SC|RC|OL|AC|SA|CS)(?:\s+\d+)?$/i,
    '',
  ).trim()

  const locationQueries = [
    postalCity,
    trailingLocation === trimmedLocation ? undefined : trailingLocation,
    clubLocation,
    trimmedLocation,
  ]

  return [...new Set(locationQueries.filter(
    (query): query is string => Boolean(query),
  ))]
}

export function findClosestWeatherHour(times: string[], date: string, eventTime: string) {
  const requestedTime = eventTime.match(/^([01]\d|2[0-3]):([0-5]\d)$/)
  if (!requestedTime) return -1

  const targetMinutes = Number(requestedTime[1]) * 60 + Number(requestedTime[2])
  let closestIndex = -1
  let closestDifference = Number.POSITIVE_INFINITY

  times.forEach((time, index) => {
    if (!time.startsWith(`${date}T`)) return
    const hourlyTime = time.slice(11, 16).match(/^([01]\d|2[0-3]):([0-5]\d)$/)
    if (!hourlyTime) return

    const forecastMinutes = Number(hourlyTime[1]) * 60 + Number(hourlyTime[2])
    const difference = Math.abs(forecastMinutes - targetMinutes)
    if (difference < closestDifference) {
      closestIndex = index
      closestDifference = difference
    }
  })

  return closestIndex
}

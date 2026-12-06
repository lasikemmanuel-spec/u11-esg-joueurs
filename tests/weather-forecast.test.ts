import { describe, expect, it } from 'vitest'
import { findClosestWeatherHour, getWeatherLocationQueries } from '@/lib/weather-forecast'

describe('getWeatherLocationQueries', () => {
  it('uses the city from a French postal address instead of street words', () => {
    const queries = getWeatherLocationQueries('51 rue Guy Moquet - 59120 Loos')
    expect(queries).toContain('Loos')
    expect(queries).not.toContain('Rue')
  })

  it('uses a venue city or the city portion of a club name', () => {
    expect(getWeatherLocationQueries('Stade municipal, Faches-Thumesnil')[0]).toBe('Faches-Thumesnil')
    expect(getWeatherLocationQueries('Faches Thumesnil FC 2')[0]).toBe('Faches Thumesnil')
  })
})

describe('findClosestWeatherHour', () => {
  const hours = [
    '2026-11-26T17:00',
    '2026-11-26T18:00',
    '2026-11-26T19:00',
    '2026-11-27T18:00',
  ]

  it('finds the forecast for the event hour', () => {
    expect(findClosestWeatherHour(hours, '2026-11-26', '18:00')).toBe(1)
  })

  it('uses the nearest forecast hour when the event starts between hours', () => {
    expect(findClosestWeatherHour(hours, '2026-11-26', '18:40')).toBe(2)
    expect(findClosestWeatherHour(hours, '2026-11-26', '18:30')).toBe(1)
  })

  it('returns no forecast when the date or event time is invalid', () => {
    expect(findClosestWeatherHour(hours, '2026-11-25', '18:00')).toBe(-1)
    expect(findClosestWeatherHour(hours, '2026-11-26', '')).toBe(-1)
  })
})

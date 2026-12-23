import { afterEach, describe, expect, it, vi } from 'vitest'
import { keepScreenAwake } from '@/lib/screen-wake-lock'

function setup() {
  const sentinels: { released: boolean; release: () => Promise<void> }[] = []
  const request = vi.fn(async () => {
    const sentinel = {
      released: false,
      release: vi.fn(async () => {
        sentinel.released = true
      }),
    }
    sentinels.push(sentinel)
    return sentinel
  })
  const document = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  vi.stubGlobal('navigator', { wakeLock: { request } })
  vi.stubGlobal('document', document)
  const changeVisibility = async (state: string) => {
    document.visibilityState = state
    document.dispatchEvent(new Event('visibilitychange'))
    await Promise.resolve()
  }
  return { sentinels, request, changeVisibility }
}

afterEach(() => vi.unstubAllGlobals())

describe('keepScreenAwake', () => {
  it('prend le verrou puis le rend à l’arrêt', async () => {
    const { sentinels, request } = setup()
    const stop = keepScreenAwake()
    await Promise.resolve()
    expect(request).toHaveBeenCalledWith('screen')

    stop()
    expect(sentinels[0].released).toBe(true)
  })

  it('redemande le verrou quand la page redevient visible', async () => {
    const { sentinels, request, changeVisibility } = setup()
    const stop = keepScreenAwake()
    await Promise.resolve()

    sentinels[0].released = true
    await changeVisibility('hidden')
    expect(request).toHaveBeenCalledTimes(1)
    await changeVisibility('visible')
    expect(request).toHaveBeenCalledTimes(2)
    stop()
  })

  it('rend un verrou obtenu après l’arrêt', async () => {
    const { sentinels } = setup()
    keepScreenAwake()()
    await Promise.resolve()
    await Promise.resolve()
    expect(sentinels[0].released).toBe(true)
  })

  it('ne fait rien sur un appareil sans verrou d’écran', () => {
    vi.stubGlobal('navigator', {})
    expect(() => keepScreenAwake()()).not.toThrow()
  })
})

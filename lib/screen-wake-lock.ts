/**
 * Empêche l'écran de se mettre en veille tant que la fonction retournée n'a pas été appelée.
 * Le navigateur retire le verrou dès que la page est masquée : il est redemandé au retour.
 * Sans effet si l'appareil ne le permet pas.
 */
export function keepScreenAwake() {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return () => {}

  let lock: WakeLockSentinel | null = null
  let pending = false
  let stopped = false

  const acquire = async () => {
    if (stopped || pending || document.visibilityState !== 'visible' || (lock && !lock.released)) return
    pending = true
    try {
      const acquired = await navigator.wakeLock.request('screen')
      if (stopped) await acquired.release()
      else lock = acquired
    } catch {
      // Refusé par l'appareil (batterie faible par exemple) : le match continue sans verrou.
    } finally {
      pending = false
    }
  }

  const handleVisibilityChange = () => void acquire()
  document.addEventListener('visibilitychange', handleVisibilityChange)
  void acquire()

  return () => {
    stopped = true
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    void lock?.release().catch(() => undefined)
    lock = null
  }
}

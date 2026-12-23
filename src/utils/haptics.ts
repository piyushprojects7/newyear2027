/**
 * Subtle haptic feedback for touch devices (Android Chrome / supported browsers).
 * iOS Safari ignores navigator.vibrate, so every call is safely optional.
 */
export function vibrate(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  if (typeof window !== 'undefined' && !window.matchMedia('(pointer: coarse)').matches) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Unsupported or blocked by the browser.
  }
}

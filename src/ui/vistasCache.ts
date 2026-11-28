/**
 * Perceived-performance helpers (S11).
 *
 * The controllers keep the last raw snapshot of their port, so a view can be
 * derived synchronously for any period or scope. These helpers let the screen
 * contexts (a) read that view during render and (b) skip the re-render when a
 * background revalidation brought back exactly the same data.
 */

/** A cached snapshot is used for this long before a silent revalidation. */
export const VENTANA_FRESCURA_MS = 30_000

/**
 * Reads a synchronous cache accessor. `conRetardo` in the dev-only demo mode
 * wraps every controller method in a promise, so a thenable means "no cache":
 * the screen falls back to the ordinary loading path instead of rendering a
 * promise.
 */
export function lecturaSincrona<T>(valor: T | null | undefined): T | null {
  if (valor === null || valor === undefined) return null
  if (typeof (valor as { then?: unknown }).then === 'function') return null
  return valor
}

/**
 * Cheap structural signature of a derived view. Object identity never helps
 * here (each derivation builds new objects), so a stable string is what lets a
 * revalidation avoid a re-render when nothing changed.
 */
export function firmaDatos(valor: unknown): string {
  return JSON.stringify(valor)
}

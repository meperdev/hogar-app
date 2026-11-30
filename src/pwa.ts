const INTERVALO_ACTUALIZACION_MS = 60_000

type ContenedorServiceWorker = Pick<
  ServiceWorkerContainer,
  'controller' | 'addEventListener' | 'removeEventListener' | 'getRegistration'
>

/**
 * Keeps an open PWA on the latest build without asking for a manual reload.
 *
 * The service worker is built with `skipWaiting` + `clientsClaim`, so after a
 * deploy the new worker takes control of the page. This listens for that
 * takeover and reloads once; without it the tab keeps running the old shell
 * until someone reloads by hand, which is exactly how a fresh deploy looks
 * stuck on the previous version.
 *
 * The first install also claims the page: reload only when another worker was
 * already in charge, so the very first visit is not a double load.
 *
 * It also asks for an update once a minute and whenever the app becomes
 * visible again, so a PWA resumed from the background does not wait for a
 * navigation to notice a new version.
 */
export function actualizarAlPublicar(
  contenedor: ContenedorServiceWorker | undefined = navigator.serviceWorker,
  recargar: () => void = () => window.location.reload(),
  intervaloMs = INTERVALO_ACTUALIZACION_MS,
): () => void {
  if (!contenedor) return () => {}

  let teniaControl = Boolean(contenedor.controller)
  let recargando = false

  const alCambiarControl = () => {
    const controla = Boolean(contenedor.controller)
    if (!teniaControl) {
      teniaControl = controla
      return
    }
    if (!controla || recargando) return
    recargando = true
    recargar()
  }
  contenedor.addEventListener('controllerchange', alCambiarControl)

  const revisar = () => {
    void contenedor
      .getRegistration()
      .then((registro) => registro?.update())
      .catch(() => {})
  }
  const temporizador = window.setInterval(revisar, intervaloMs)
  const alVolverVisible = () => {
    if (document.visibilityState === 'visible') revisar()
  }
  document.addEventListener('visibilitychange', alVolverVisible)

  return () => {
    contenedor.removeEventListener('controllerchange', alCambiarControl)
    window.clearInterval(temporizador)
    document.removeEventListener('visibilitychange', alVolverVisible)
  }
}

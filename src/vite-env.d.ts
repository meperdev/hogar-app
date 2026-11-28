/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** `1` enables the dev-only demo data mode. */
  readonly VITE_DEMO?: string
  /** Artificial delay in milliseconds applied to every demo port/controller call. */
  readonly VITE_DEMO_DELAY_MS?: string
}

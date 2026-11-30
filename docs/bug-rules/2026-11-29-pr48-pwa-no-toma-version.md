# La PWA seguía mostrando la versión anterior después de un deploy

- Síntoma: al publicar una versión nueva, la app instalada (y una pestaña abierta) seguía mostrando el shell viejo; parecía que el deploy no había llegado. Recién cambiaba al cerrar y reabrir o al limpiar los datos del sitio.
- Causa: `vite-plugin-pwa` estaba en `autoUpdate` con `skipWaiting`/`clientsClaim`, pero nadie escuchaba el cambio de control del service worker: el worker nuevo se activaba y la página seguía ejecutando el bundle viejo. Tampoco se consultaba la versión al volver a foco, así que una PWA abierta durante horas no se enteraba.
- Prevención (regla / tipo / test): `src/pwa.test.ts` exige que `controllerchange` recargue una sola vez (sin recargar en la primera instalación) y que se consulte `registration.update()` cada minuto y al volver a `visible`; además controla que `main.tsx` enganche la actualización. En el host, `sw.js` no debe servirse con TTL de navegador largo (Cloudflare: Browser Cache TTL «Respect Existing Headers» o una Cache Rule para `/sw.js`).
- PR: pendiente

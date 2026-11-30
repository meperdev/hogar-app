# Las hojas y diálogos se abrían con un velo gris de golpe y el panel translúcido

- Síntoma: al abrir una hoja o un diálogo se veía un flash de fondo gris ("humo") detrás y la página se transparentaba a través del panel; la entrada se sentía con lag.
- Causa: el velo entraba con la curva expo de movimiento (`--ease-out`), que en un fade de 150 ms salta al 54 % de opacidad en el primer frame pintado y al 91 % a los 34 ms; además el panel animaba `opacity` de 0 a 1 durante 220 ms, así que la página se veía a través de su superficie blanca.
- Prevención (regla / tipo / test): `animacionesSuperposiciones.test.ts` exige que `@keyframes hogar-hoja-entrar` no toque `opacity`, que la hoja entre desde `translateY(100%)` y que `.hogar-scrim` use una curva de opacidad simple en vez de la expo de movimiento.
- PR: pendiente

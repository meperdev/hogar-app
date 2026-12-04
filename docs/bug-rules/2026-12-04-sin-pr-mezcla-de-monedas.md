# Un total podía sumar centavos de dólar a pesos

- Síntoma: en revisión, el total de un mes aceptaba centavos de dólar como si fueran pesos. Formas como `Number(usd)`, `+usd`, `$${usd}`, `JSON.stringify(usd)` o un cast `usd as unknown as number` compilaban, así que una cifra de dólares podía entrar a un total en COP.
- Causa: `CentavosUsd` era un número con marca de tipo, y una marca no impide las conversiones implícitas a `number` que hacen `Number`, `+`, las plantillas de texto, `String`, `parseInt`, `parseFloat` y los casts. El compilador aceptaba además `centavosUsd(pesos)` y tipos nuevos declarados como `number`.
- Prevención (regla / tipo / test): `CentavosUsd` es opaco en tipos (objeto con símbolo único) y opaco en la regla: `src/domain/reglaMonedas.ts` usa la API del compilador para recorrer `src` y denunciar cada uso de centavos como número, texto o JSON, la entrada/salida de centavos fuera de `dolares.ts`, `src/data` y `src/app/demo`, los casts hacia `CentavosUsd` y todo tipo con "centavos" declarado como `number`. Sus pruebas viven en `src/domain/contratoDivisas.test.ts` y fallan por cada forma prohibida.
- PR: pendiente

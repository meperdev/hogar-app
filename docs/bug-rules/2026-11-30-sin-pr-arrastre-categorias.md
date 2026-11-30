# El arrastre de categorías no seguía el dedo

## Síntoma

En **Categorías** el asa no movía nada: la fila solo saltaba a su nuevo lugar al
soltar, mientras **Medios de pago** y **Comercios** movían la fila y corrían a
sus vecinas en vivo.

## Causa

La lista de categorías reimplementaba el gesto por su cuenta con `pointerdown` y
`pointerup` únicamente, así que no tenía `pointermove`, ni desplazamiento
capturado, ni corrimiento de vecinos. Existían dos copias más de la misma lógica
en medios de pago y comercios.

## Regla que lo previene

Un solo `useArrastreReordenable` concentra la captura, el tope de desplazamiento,
el corrimiento de vecinos y el orden persistido de los tres catálogos.
`src/ui/hogar/hogar.test.tsx` arrastra una categoría con eventos de puntero y
verifica los desplazamientos en vivo y el orden guardado.

## PR

Sin PR todavía.

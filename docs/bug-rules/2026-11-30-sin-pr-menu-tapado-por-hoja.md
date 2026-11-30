# Menú de acciones tapado por la hoja

## Síntoma

En **Editar mascota**, abrir el menú de acciones y tocar **Eliminar mascota** no
hacía nada útil: el menú se cerraba y no aparecía la confirmación.

## Causa

El menú se pintaba en una capa `z-[70]` y toda hoja inferior en `z-[80]`. El
puntero real nunca llegaba al ítem: el toque caía en el formulario de atrás y el
manejador de clic afuera cerraba el menú.

## Regla que lo previene

`MenuAcciones` es la capa transitoria más alta (`z-[100]`), por encima de hojas y
confirmaciones. `src/ui/sistema/reglasDiseno.test.ts` fija el orden de esas
capas.

## PR

Sin PR todavía.

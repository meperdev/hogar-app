# Mascota duplicada sin forma de eliminarla

## Síntoma

Una mascota creada dos veces aparecía como dos tiles idénticos en el filtro de
Mascotas y no había ninguna acción para quitarla.

## Causa

La edición de mascotas existía, pero la tabla no tenía un camino de borrado:
solo `activa` y un tombstone que ninguna RPC escribía.

## Regla que lo previene

El lote `mascota_eliminar` exige el `base_seq` observado, hace soft delete
(`activa=false`, `eliminado_en`), saca a la mascota de los filtros y la libera
de `item_despensa.mascota_ids`; las compras históricas conservan su etiqueta.
La cubren `27_mascota_colores_eliminar.sql` y la prueba de eliminación en
`src/ui/mascotas/Mascotas.test.tsx`.

## PR

Sin PR todavía.

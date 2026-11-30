# Comercio duplicado sin forma de eliminarlo

## Síntoma

Un comercio creado por error solo se podía archivar. Los duplicados archivados
seguían ocupando la lista de "Comercios archivados" con únicamente la acción
Reactivar.

## Causa

`comercio_frecuente` solo exponía crear, editar, archivar y reordenar. Las
filas archivadas conservaban `eliminado_en` nulo y no había RPC de borrado.

## Regla que lo previene

`eliminar_comercio_frecuente` hace soft delete (`eliminado_en`, `activo=false`)
sobre activos y archivados; el nombre vuelve a quedar libre y las compras
históricas no se tocan. La cubren `26_catalogos_crud.sql` y
`src/ui/hogar/hogar.test.tsx`.

## PR

Sin PR todavía.

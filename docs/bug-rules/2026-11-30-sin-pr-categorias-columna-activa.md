# El catálogo de categorías consultaba una columna inexistente

## Síntoma

El catálogo de categorías del hogar no cargaba desde Supabase.

## Causa

La consulta pedía `activo`, el campo de la respuesta de las RPC, en lugar de la
columna de la tabla, que se llama `activa`.

## Regla que lo previene

La consulta PostgREST aliasa `activa` como `activo` y el adaptador valida el
campo con su esquema de lectura.

## PR

Sin PR todavía.

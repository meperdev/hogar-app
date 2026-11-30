# Chip de comercio recortado

## Síntoma

En Compra rápida, "Más por menos" e "Hiperconcentrados" se cortaban a media
palabra en la segunda línea del tile de 88 px.

## Causa

El tile fijo de 88 px combinaba un avatar de 40 px, `gap-2`, dos líneas de
texto de 12 px y padding vertical: el contenido superaba la altura y
`overflow-hidden` recortaba la segunda línea.

## Regla que lo previene

`ChipComercio` reserva el alto con avatar de 36 px, `gap-1.5` y texto de 11 px
con `line-clamp-2`; el test `src/ui/sistema/ChipComercio.test.tsx` fija esas
medidas para que un nombre largo siga mostrando dos líneas completas.

## PR

Sin PR todavía.

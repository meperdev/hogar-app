# FilaLista nunca dibujaba el divisor entre filas
- Síntoma: las listas agrupadas (`Lista` + `FilaLista`) se veían sin separadores; pantallas como balance y mascotas dibujaban un divisor local (`separadorFila`) para compensar.
- Causa: el divisor era un `::after` de la fila interna con `last:after:hidden`; la fila interna siempre es el último hijo de su envoltorio `role="listitem"`, así que el divisor quedaba oculto en todas las filas.
- Prevención (regla / tipo / test): el divisor vive en el envoltorio `role="listitem"`; `src/ui/sistema/componentes.test.tsx` verifica que todas las filas menos la última tengan divisor y que los subtítulos de grupo no lo tengan.
- PR: pendiente (rama `feat/ui-premium-sistema-diseno`).

# Una tarjeta de crédito salía en Compra, pero no en el catálogo de Hogar

- Síntoma: al registrar una obligación, su tarjeta aparecía para pagar en Compra, pero no en Medios de pago, donde se ordena y edita.
- Causa: Compra une `medio_de_pago` y `pasivo`; el catálogo de Hogar leía solo `medio_de_pago`. Además, `pasivo` no tenía dónde guardar su posición.
- Prevención (regla / tipo / test): el catálogo de Hogar obtiene las obligaciones con `armarCatalogo`, la misma función que usa Compra, y ambos usan `compararOrdenDeCompra`. Las pruebas de `mediosDePago`, `compraRapida`, `hogar` y `30_orden_medios_de_compra.sql` fijan la lista, el orden y los permisos.
- PR: pendiente.

# La demo movía de sección sin avanzar la versión

- Síntoma: en modo demo se podían encadenar dos movimientos del mismo ítem con la versión vieja y el segundo se aplicaba, a diferencia del servidor.
- Causa: `crearPuertoListaDemo` validaba `seq === base_seq` para el tombstone, pero al aplicar un `item_lista_seccion` cambiaba la sección sin incrementar `seq`; el siguiente lote seguía pareciendo vigente.
- Prevención (regla / tipo / test): el puerto demo avanza `seq` al aplicar un movimiento, igual que `sync_push_lista`, así que un segundo lote con la versión anterior se rechaza con `conflicto`. Test en `src/app/demo/puertosDemo.test.ts` (`la demo avanza la versión y rechaza un movimiento viejo`).
- PR: pendiente (`feat/lista-secciones`).

# Dos movimientos seguidos chocaban por la misma versión

- Síntoma: mover el mismo ítem dos veces sin conexión producía un conflicto falso y el segundo cambio se perdía.
- Causa: cada toque encolaba un lote `item_lista_seccion` con el mismo `base_seq`. Al drenar, el primero avanzaba la versión del servidor y el segundo se rechazaba como conflicto aunque el usuario solo había corregido su elección.
- Prevención (regla / tipo / test): `ListaPort.reescribirMovimientoPendiente` reescribe el lote pendiente nunca intentado en vez de encolar otro; si ya se intentó, el controlador relee la versión y solo entonces encola. Test en `src/data/lista.test.ts` (`two offline moves do not conflict with each other`).
- PR: pendiente (`feat/lista-secciones`).

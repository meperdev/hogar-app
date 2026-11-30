# Una lectura vieja deshacía un movimiento recién encolado

- Síntoma: mover un ítem mientras la lista se estaba recargando podía mostrar la sección anterior al terminar la carga, como si el cambio no hubiera existido.
- Causa: `crearPuertoLista.leer` pedía el remoto y el outbox en paralelo. Un movimiento encolado durante la espera de la red no entraba en la fusión y la copia local quedaba pisada por la lectura vieja.
- Prevención (regla / tipo / test): la lectura del outbox ocurre después de que resuelve la lectura remota, de modo que todo lo encolado durante la espera se fusiona en la misma vista. Test en `src/data/lista.test.ts` (`a stale in-flight read does not undo a queued move`).
- PR: pendiente (`feat/lista-secciones`).

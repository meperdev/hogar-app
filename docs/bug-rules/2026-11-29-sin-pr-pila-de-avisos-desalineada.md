# La pila de avisos no mostraba lo que contaba

- Síntoma: el contador `+N` prometía más avisos de los que aparecían al expandir, el quinto aviso era inalcanzable y el sexto descartaba el más viejo sin avisar a su dueño (se perdía el `Deshacer` de una compra sin dejar rastro). Todos los avisos publicados juntos se cerraban juntos.
- Causa: `MAX_NOTIFICACIONES = 5` guardaba cinco, la pila colapsada dibujaba `slice(1, 3)` y la expandida `slice(0, 4)`; el recorte no limpiaba el temporizador ni llamaba a `onCerrar`. Además cada aviso se apilaba como nodo nuevo al cambiar de índice, así que la pila saltaba en vez de acomodarse.
- Prevención (regla / tipo / test): la pila colapsada y la expandida leen la misma lista (`VISIBLES_APILADAS = 3` solo limita lo que se dibuja detrás) y el recorte limpia reloj, salida y avisa a `onCerrar`. Todas las cápsulas viven en el mismo contenedor absoluto y solo cambian de `transform`, así que los índices se animan. Tests: "descarta el aviso más viejo al superar el máximo y avisa a su dueño" y "el contador de la pila coincide con todo lo que se ve al expandir".
- PR: pendiente.

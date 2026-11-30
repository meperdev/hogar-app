# Reescribir la sección de un alta competía con su envío

- Síntoma: mover un ítem recién agregado podía perder el cambio en silencio. El mismo movimiento también podía reportar éxito aunque la fila del outbox ya se hubiera enviado o cancelado.
- Causa: `moverAltaPendiente` leía el alta pendiente y escribía su sección sin re-chequear el estado. Si el drenaje la estaba enviando, el servidor aplicaba la sección vieja y el reenvío devolvía el recibo original; si el lote ya no existía, la escritura no cambiaba nada y la promesa igual resolvía `true`.
- Prevención (regla / tipo / test): `EntradaOutboxLista.intentadoEn` marca el lote al empezar a enviarlo. Solo se reescribe un alta nunca intentada; después de escribir se re-chequea que siga pendiente y sin intentar, y si no, se restaura el lote anterior y se devuelve `false`. Tests en `src/data/lista.test.ts` (`rewrite cannot report success for an alta concurrently drenado/cancelado`, `lost alta response cannot lose a subsequent move on receipt replay`) y `src/app/controladorLista.test.ts`.
- PR: pendiente (`feat/lista-secciones`).

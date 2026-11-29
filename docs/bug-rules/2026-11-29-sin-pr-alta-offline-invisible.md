# Un ítem agregado sin señal no aparecía en la sesión actual

- Síntoma: sin red, **Agregar a la lista** respondía bien, pero la pantalla seguía sin mostrar el ítem hasta abrir la app de nuevo; la sugerencia ya agregada seguía ofreciéndose.
- Causa: `controladorLista.cargar()` sin red devolvía la copia en memoria de la última carga en línea, que ganaba sobre la instantánea combinada con el outbox.
- Prevención (regla / tipo / test): sin red, el controlador prefiere la instantánea combinada con el outbox. Test en `src/data/lista.test.ts` ("S1/S5/S7: un alta sin red…": controlador actual y uno nuevo muestran el ítem).
- PR: pendiente (`feat/lista-mercado`).

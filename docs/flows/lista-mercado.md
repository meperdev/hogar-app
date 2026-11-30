# Flujo: Lista de mercado

> **Contrato de datos:** `ItemLista` y `CompraItemLista` en [data-model.md](../data-model.md) §3.17–3.18 e invariantes I27–I30. Diseño aprobado en [plans/2026-11-29-lista-mercado-design.md](../plans/2026-11-29-lista-mercado-design.md).

Una lista compartida del hogar para la salida de mercado. Los ítems que se compran en una salida quedan vinculados a **una sola** `Compra` con el total del recibo. La lista es intención; la compra es el hecho de dinero.

## Pantallas

| Pantalla | Propósito |
| --- | --- |
| **Lista de mercado** (`/lista`) | Sugerencias de mascotas en alerta, ítems para comprar con carrito local, alta de ítems, comprados y la acción principal **Registrar compra (N)**. Se entra desde **Compra rápida**. |
| **Compra rápida con ítems de la lista** (`/compra`) | La compra llega prellenada: ámbito Hogar fijo, descripción con los nombres y la sección **Ítems de la lista** con precio de referencia opcional. |

## Flujo paso a paso

### 1. Armar la lista

1. Desde **Compra rápida**, el usuario abre **Lista de mercado**.
2. Agrega ítems con nombre, cantidad opcional ("Leche", "2 L") y **sección**. La sección se sugiere por el nombre mientras escribe (por ejemplo "leche" sugiere "Lácteos y huevos") y la persona puede cambiarla; al agregar, la sugerencia vuelve a mandar. El ítem aparece al instante, con o sin señal: la pantalla es **local primero** y el envío y la revalidación con el servidor van en segundo plano.
3. Si un insumo de mascotas está en alerta, aparece en **Sugerencias**; **Agregar** lo suma a la lista vinculado a su insumo y en la sección **Mascotas**. Las sugerencias se derivan y no se guardan.
4. **Para comprar** se agrupa por pasillo en el orden fijo del catálogo, sin grupos vacíos. Los ítems anteriores a las secciones se muestran en **Otros**.
5. Cada ítem se puede mover de sección desde su fila (botón **Mover … de sección** → hoja con los pasillos, el actual marcado). El cambio es local primero: se ve al instante y el lote sale en segundo plano. Si el alta del ítem todavía no salió, se reescribe su sección; si el alta ya se estaba enviando, el movimiento espera una sola lectura de la red para conocer la versión del servidor y no pisa el cambio.

### 2. Comprar

1. En el súper, el usuario marca cada ítem que echa al carrito. El carrito es local del dispositivo: sobrevive si se cierra la app y no se sincroniza.
2. Toca **Registrar compra (N)**. Se abre la compra rápida prellenada.
3. Escribe el total o escanea el QR DIAN (precarga total, fecha, NIT y CUFE). El QR nunca trae los productos.
4. Puede anotar un **precio de referencia (estimado)** por ítem. Nunca cambia el total ni suma en reportes.
5. Si abrió la compra por error, **Quitar de esta compra** suelta los ítems y devuelve el selector de ámbito.
6. Al guardar, un solo lote crea la `Compra` y un `CompraItemLista` por ítem marcado.

### 3. Después de guardar

1. Si había insumos de mascotas entre los comprados, la app ofrece **Poner al 100 %**: un ajuste de nivel por insumo, cada uno en su propio lote. Si la compra se anula después, el nivel no se revierte solo.
2. Los ítems pasan a **Comprados** en cuanto se guarda la compra, aunque siga pendiente de sincronizar. El carrito se limpia cuando la compra ya no está pendiente.

## Bordes

| Caso | Comportamiento |
| --- | --- |
| Agregar o marcar en el carrito | Se ve al instante desde la copia local; marcar no va al servidor y agregar se envía en segundo plano |
| Abrir la lista con copia guardada | Se pinta la copia local y se revalida con el servidor sin esqueleto |
| El servidor rechaza un alta enviada en segundo plano | El ítem desaparece al revalidar y el motivo se muestra en el aviso de sincronización |
| El servidor rechaza un cambio de sección | El ítem vuelve a la sección del servidor al revalidar, sigue visible y el motivo se muestra en el aviso de sincronización |
| Mover un ítem cuya alta aún no salió | Se reescribe la sección del alta en el outbox; no se envía un lote de movimiento aparte |
| Mover un ítem cuya alta se está enviando | La vista local cambia ya; la siguiente lectura trae la versión del servidor y recién entonces sale el lote de movimiento |
| Ítem eliminado en otro dispositivo antes de guardar | Sale del lote con un aviso; la compra se guarda igual |
| El servidor rechaza la compra por un ítem inexistente | La compra no se guarda, el carrito se conserva y se muestra el motivo |
| Alta del ítem rechazada mientras la compra esperaba | La compra se envía sin ese vínculo y queda un aviso no bloqueante |
| Dos miembros compran el mismo ítem | Ambas compras quedan vinculadas; el ítem sigue comprado y ningún total cambia |
| Eliminar un ítem que cambió en el servidor | Se rechaza con conflicto y se avisa; nada se sobrescribe |
| Se anula la compra | Sus ítems vuelven a pendientes sin escribir sobre ellos |

# Lista de mercado: diseño (aprobado 29 nov 2026)

> Diseño aprobado por Santiago el 29 nov 2026. Si algo de este archivo contradice el código o los tests, ganan el código y los tests (ver AGENTS.md).

## Objetivo

Una lista de mercado compartida del hogar que se conecta con los gastos: los ítems que se compran en una salida quedan vinculados a **una sola** `Compra` con el total del recibo. La lista es intención; la compra es el hecho. La lista nunca suma a ningún total.

## Alcance de la primera versión

- Una sola lista, de ámbito hogar, compartida por todos los miembros.
- Ítems con nombre, cantidad opcional (texto libre, por ejemplo "2 kg") y vínculo opcional a un insumo de despensa (`item_despensa_id`).
- Sugerencias derivadas: los insumos de despensa en alerta que no estén pendientes en la lista.
- "Registrar compra" con los ítems marcados en el carrito: abre la compra rápida prellenada; el total se escribe a mano o se toma del QR DIAN existente.
- Precio de referencia opcional por ítem, solo informativo.
- Después de guardar, la app ofrece poner al 100% el nivel de cada insumo de despensa comprado (ajuste).

Fuera de la primera versión: OCR del tiquete y XML por correo (fase 2 de [dian-qr.md](../dian-qr.md)); varias listas; listas personales; carrito visible en vivo para el otro miembro.

## Por qué no se leen los productos del QR

El QR de la factura electrónica DIAN solo trae cabecera (`NumFac`, `FecFac`, `HorFac`, `NitFac`, `DocAdq`, `ValFac`, `ValIva`, `ValOtroIm`, `ValTolFac`, CUFE) o la URL de consulta; nunca los ítems ([dian-qr.md](../dian-qr.md)). El modelo queda preparado para que OCR o XML **sugieran** ítems y precios más adelante: escriben en el mismo vínculo `CompraItemLista`.

## Modelo

### `ItemLista` (replicada, carril del hogar)

| Campo | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| `id` | `uuid` | no | |
| `hogar_id` | `uuid` | no | |
| `nombre` | `text` | no | Mismo límite que los nombres visibles (`private.nombre_visible`) |
| `cantidad` | `text` | sí | Texto libre corto |
| `item_despensa_id` | `uuid` | sí | FK → `ItemDespensa(id)` del mismo hogar |
| columnas de sync | | | Las mismas de toda tabla replicada, con tombstone `eliminado_en` |

### `CompraItemLista` (replicada, carril del hogar, solo inserción)

| Campo | Tipo | Nulo | Notas |
| --- | --- | --- | --- |
| `id` | `uuid` | no | |
| `hogar_id` | `uuid` | no | |
| `compra_id` | `uuid` | no | FK → `Compra(id)`; la compra debe ser de ámbito `hogar` |
| `item_lista_id` | `uuid` | no | FK → `ItemLista(id)` del mismo hogar |
| `precio_referencia` | `bigint` | sí | Pesos enteros `> 0`. Informativo |
| columnas de sync | | | |

Único entre vínculos vigentes: `(compra_id, item_lista_id)`.

### Estado derivado (nunca guardado)

- Un ítem está **comprado** si tiene al menos un `CompraItemLista` vigente cuya `Compra` no está anulada. Si no, está **pendiente**.
- Anular la compra devuelve sus ítems a pendientes sin escribir nada sobre ellos.
- Las **sugerencias** son los `ItemDespensa` activos en alerta sin un `ItemLista` pendiente que los referencie.

### Carrito

El check del carrito es estado **local** del dispositivo (Dexie, no replicado). Se conserva si la app se cierra a mitad del mercado y se limpia al guardar la compra.

## Por qué el vínculo es una tabla de solo inserción

La sync no usa *last write wins*: una versión vieja rechaza el lote completo ([architecture.md](../architecture.md) §5.5). Si "comprado" fuera un campo editable del ítem, dos miembros comprando lo mismo sin señal producirían un conflicto que rechazaría también la `Compra`. Con un vínculo que solo se inserta, ambos lotes entran: dos compras con el mismo ítem son válidas y no suman nada, porque el ítem no tiene monto.

## Flujo "Registrar compra"

1. En `/lista` el usuario marca ítems en el carrito y toca "Registrar compra (N)".
2. Se abre la compra rápida prellenada: ámbito `hogar` fijo y descripción con los nombres marcados. El total se escribe o se escanea con el QR DIAN existente (precarga total, fecha, NIT y CUFE, con su deduplicación).
3. El usuario puede anotar un precio de referencia por ítem; la UI lo rotula como "estimado".
4. Al guardar, **un solo lote atómico** crea la `Compra` y un `CompraItemLista` por cada ítem marcado.
5. Si había insumos de despensa entre los marcados, la app ofrece un ajuste al 100% por cada uno, cada uno en su propio lote ([data-model.md](../data-model.md) §3.14: un ajuste no crea ni modifica compras). Costo aceptado: si la compra se anula, el nivel no se revierte solo.

## Invariantes nuevos

| Id | Regla |
| --- | --- |
| L1 | `precio_referencia` nunca entra en totales de gasto, balance, aportes ni reportes |
| L2 | `CompraItemLista` solo se inserta; el estado comprado/pendiente se deriva |
| L3 | Un `CompraItemLista` solo admite compras de ámbito `hogar` |
| L4 | Dos compras con el mismo ítem son válidas y no cambian ningún total |
| L5 | `ItemLista`, `CompraItemLista` y la `Compra` referida pertenecen al mismo hogar |

## Errores y bordes

- Si el lote de la compra se rechaza (conflicto, CUFE duplicado), el carrito local queda intacto para reintentar.
- Un ítem eliminado en otro dispositivo mientras se compraba sale del lote con un aviso.
- El vínculo con una compra personal se rechaza en el dominio y en el servidor.

## Pruebas

- Dominio: derivación pendiente/comprado, incluida la compra anulada.
- Dominio: los precios de referencia no aparecen en los totales del mes (L1).
- Sugerencias: excluyen insumos ya pendientes.
- Lote: un fallo no deja vínculos huérfanos.
- Sync: dos miembros compran el mismo ítem sin conflicto (L4).
- SQL/RLS: vínculo con compra personal rechazado (L3) y aislamiento por hogar (L5).

## Riesgo

Tablas nuevas con migración y RLS: PR `semaforo:rojo`.

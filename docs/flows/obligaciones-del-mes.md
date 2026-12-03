# Flujo: Obligaciones del mes

> **Contrato de datos:** las entidades, campos e invariantes de este flujo siguen `docs/data-model.md`, que llega en el PR #2.

Concentrar en una sola vista todo lo que hay que pagar en el mes calendario en curso —`Cuota` de tarjetas, créditos y deudas, más instancias de `Obligacion` recurrente (arriendo, servicios, suscripciones)— separando estrictamente **consumo**, **capital de cuotas (pagado vs pendiente)** y **costo financiero** para que nunca exista doble conteo.

## Objetivo

- Responder de un vistazo: *"¿Qué falta pagar este mes, cuánto ya se pagó de deuda, cuánto sigue pendiente, cuándo vence y a quién pertenece cada pasivo?"*.
- Permitir que **cualquier miembro** registre un `PagoDeDeuda` (incluso si el `Pasivo` pertenece a otro miembro): si el pasivo tiene `ambito = 'hogar'`, el abono aporta **completo** a quien pagó **sin generar deuda entre miembros**; si tiene `ambito = 'personal'`, aporta **`$0`**.
- Distinguir la política de propiedad de fase 1: **`Tarjeta` y `Credito` pertenecen solo a un `Miembro`**; una **`Deuda` (informal o no bancaria) puede pertenecer a un `Miembro` o al `Hogar`** (ej. el préstamo de la remodelación de la cocina es `Pasivo` tipo `deuda` del hogar, no un crédito bancario).
- Permitir crear tarjetas, créditos y deudas con **`Sin tasa` preseleccionado por defecto**, alta de deuda previa mediante `PlanDeCuotas(origen='saldo_inicial')` y alta de préstamos en efectivo mediante `PlanDeCuotas(origen='desembolso')` (en `Credito` o `Deuda`, nunca `Tarjeta`).

## Pantallas

| Pantalla | Propósito | Mockup |
| --- | --- | --- |
| **Obligaciones del mes** | Resumen separado de Consumo real (hogar, con desglose verificable) / Capital pagado (cuotas, separado en **pagado** como `PagoDeDeuda` y **pendiente**) / Costo financiero (balde aparte) + lista de obligaciones pendientes y pagadas del mes. | [obligaciones-del-mes.html](../../design/mockups/obligaciones-del-mes.html) |
| **Registrar pago de obligación** | Confirmar `MedioDePago` de origen, fecha de pago (`25 nov`, vencimiento) y desglose del abono (`PagoDeDeuda` con `tipo = 'abono'` por `$106.299` = capital aplicado `$100.000` + `CostoFinanciero` `$6.299` ya causado y cargado al pasivo ligado a `cuota_id`; saldo causado `$306.299 → $200.000`), rechazar un segundo pago enlazado al mismo `cuota_id` ya cubierto (posible duplicado: no se puede confirmar ni dividir; solo cancelar o registrar como adelanto sin `cuota_id`), validar sobrepago real frente al tope único (monto mayor que el saldo causado a la fecha: división en `abono` hasta ese tope + `saldo_a_favor` solo por el excedente con confirmación explícita) y confirmar el pago. | [registrar-pago-obligacion.html](../../design/mockups/registrar-pago-obligacion.html) |
| **Nueva tarjeta, crédito o deuda** | Alta de `Pasivo` (`Tarjeta` o `Credito` de un miembro; `Deuda` de miembro u hogar), tasa opcional con **`Sin tasa` preseleccionada** y conversión exacta E.A.⇄M.V., más bloque de plan de capital (`origen = 'saldo_inicial'` para deuda previa o `origen = 'desembolso'` para préstamo en efectivo). | [nueva-tarjeta-credito.html](../../design/mockups/nueva-tarjeta-credito.html) |

## Flujo paso a paso

### 1. Consultar obligaciones y verificar que no hay doble conteo

1. El usuario toca **Obligaciones** en la barra de navegación inferior.
2. En la parte superior aparecen tres tarjetas diferenciadas (todos valores **DERIVADOS**, nunca guardados ni sumados entre sí):
   - **Consumo real (hogar):** `Σ Compra.monto_total` filtrando **`Compra.ambito = 'hogar'`** con `fecha` en noviembre (salvo que el usuario encienda su preferencia local `incluir_personales`, que suma únicamente sus propias compras personales sin alterar aportes). Incluye compras a cuotas guardadas una sola vez y excluye pagos de deuda y borradores sin guardar. Desglose verificable de noviembre (**`$3.112.000`**):
     - `05 nov` · Arriendo apartamento (obligación · Santiago): `$1.800.000`
     - `10 nov` · Mercado Éxito a 3 cuotas (**compra guardada** en `Visa ••4521`, corte 15 nov, cuota 1 vence 25 nov): `$300.000`
     - `18 nov` · Servicios públicos EPM (obligación · Camila): `$285.000`
     - `08–15 nov` · Compras de Mascotas (`$115.000 + $20.000 + $42.000 + $68.000` · Camila, ámbito hogar y categoría `Mascotas`): `$245.000`
     - `Noviembre` · Compras diarias del hogar de contado (Camila): `$482.000`
     - *(Nota: la compra de Mercado Éxito por `$300.000` del **22 nov** en [compra-cuotas.html](../../design/mockups/compra-cuotas.html) —con primera cuota el `25 dic`— es una **simulación sin guardar** del flujo de cuotas y por eso no suma al `$3.112.000` de noviembre; las compras personales de `$140.000` también quedan fuera por defecto).*
   - **Capital pagado (cuotas):** el título distingue explícitamente que el valor destacado (**`$220.000`**) es únicamente el **capital pagado (`PagoDeDeuda`)**, separado del **capital pendiente (`$450.000`)** de la agenda del mes (total cuotas del mes `$670.000`). **Solo lo pagado (`$220.000`) es `PagoDeDeuda` real**; el capital pendiente aún no ha salido de caja.
   - **Costo financiero:** `Σ CostoFinanciero.monto` (`ambito(costo) = 'hogar'`) del mes (ej. `$68.799` = `$14.500` pagado + `$54.299` estimado pendiente), en su **balde aparte** (no es una `Categoria` de consumo).
3. Junto a las métricas se aclara la diferencia entre **agenda por `periodo`** y **gasto por `fecha`**: una obligación recurrente (ej. recibo de noviembre pagado el 2 de diciembre) cierra noviembre en la agenda por su `periodo` y suma al gasto real de diciembre por su `fecha` de pago.
   - **Deuda abierta (vista aparte del mismo resumen):** un control "<Mes> | Deuda abierta" cambia el resumen al saldo abierto de los pasivos visibles **a hoy**, repartido en **Con cuotas** (lo que ya tiene `Cuota` programada, en cualquier mes) y **Sin cuotas** (planes `sin_calendario` y costos sin `cuota_id`). Las dos partes suman el saldo. Es stock, no cargo del mes: **nunca** suma a "Por pagar en <mes>" ni a su pista, y por eso esa vista oculta el selector de mes y solo lista "Deudas, tarjetas y créditos". Derivado con `saldoPorCalendario` (`src/domain/deuda.ts`).
4. Debajo se muestra la lista de obligaciones del mes (estado **DERIVADO** por FIFO para `Cuota`, y derivado por existencia de `Compra(obligacion_id, periodo)` para `Obligacion`): **Vencidas**, **Pendientes este mes** y **Pagadas en noviembre**.
5. Cada tarjeta muestra:
   - Nombre y tipo (ej. `Cuota 1/3 · Mercado Éxito (compra guardada 10 nov)` en `Visa ••4521`, `Préstamo remodelación cocina` como **`Deuda del hogar`**, `Arriendo apartamento` en categoría **`Arriendo`**, `Servicios públicos EPM` en categoría `Servicios`).
   - **Ámbito y titular del pasivo:** `Hogar · titular Santiago`, `Hogar · titular Camila`, `Hogar · titular Hogar` (`Pasivo.tipo = 'deuda'`, `owner_tipo = 'hogar'`), `Personal · titular <Miembro>` u `Obligación del hogar`.
   - Desglose en COP enteros: capital + costo financiero exacto (ej. `$100.000 cap. + $6.299 int. = $106.299`), fecha límite y estado con icono + texto (`◷ Pendiente`, `▲ Vence pronto`, `✓ Pagado`).

### 2. Registrar el pago de una obligación (y control de pago duplicado)

1. El usuario toca **`Registrar pago`** en una `Cuota` pendiente (ej. `Cuota 1/3 · Mercado Éxito (compra guardada 10 nov)` en `Visa ••4521`, pasivo de **ámbito Hogar · titular Santiago**, `Pasivo.ambito = 'hogar'`, `owner_tipo = 'miembro'`, vencimiento 25 nov).
2. Se abre **Registrar pago de obligación** con el ejemplo fechado al vencimiento (**`25 nov` / `2026-11-25`**, cuando el interés de `$6.299` ya está causado) y el desglose precargado del cargo completo de la cuota:
   - **Fecha de pago:** **`2026-11-25`** (vencimiento de la cuota 1/3). A esa fecha el **saldo causado antes del pago** —tope único del `abono`— es **`$306.299`** (`$300.000` de capital pendiente + `$6.299` de interés causado el `2026-11-25`, sin intereses ni costos futuros).
   - **Capital aplicado a la cuota:** `$100.000` (editable si hace abono parcial o extraordinario; la `Cuota` guarda solo capital).
   - **Interés ligado a la cuota (`CostoFinanciero` cargado al pasivo):** `$6.299` (`pasivo_id = Visa ••4521`, `cuota_id = cuota-1`, `medio_de_pago_id = null`, `fecha_causacion = 2026-11-25`; calculado al crear el plan con `28,32 % E.A. → 2,0997 % M.V.`, editable contra el extracto real pasando a `origen = 'manual'`, o vacío si el pasivo está en `Sin tasa`).
   - **Total del abono (`PagoDeDeuda`, `tipo = 'abono'`, `fecha = 2026-11-25`):** **`$106.299`** (`$100.000` de capital + `$6.299` de interés ya causado y cargado al pasivo). Cabe dentro del tope único (`$306.299` al `2026-11-25`), lleva el enlace declarativo `cuota_id` por cubrir la cuota completa y baja el saldo derivado del pasivo de **`$306.299`** a **`$200.000`**.
3. El usuario elige el `MedioDePago` de origen (`medio_de_pago_id`), que define si existe aporte individual y de quién:
   - **Cuenta personal de un miembro (`owner_tipo = 'miembro'`, ej. `Nequi · Camila`):** como el pasivo es de ámbito Hogar (`Pasivo.ambito = 'hogar'`, titular Santiago), aparece el aviso de **Aporte libre**: *"Este pasivo es de ámbito Hogar · titular Santiago. Al pagarlo al vencimiento (25 nov) desde una cuenta personal de Camila, el abono de `$106.299` (`$100.000` capital + `$6.299` interés ya causado; saldo `$306.299 → $200.000`) cuenta como aporte individual de Camila y no genera deuda entre ustedes."*
   - **`Cuenta común · Hogar` (`owner_tipo = 'hogar'`):** el monto pagado es exactamente el mismo (`$106.299`, cubre la misma cuota y baja el saldo de `$306.299` a `$200.000` igual), pero **es una salida del fondo común y no hay aporte individual** (`$0` para Santiago y `$0` para Camila).
   - **Regla de aporte por `Pasivo.ambito` (§3.10 y §8 de `docs/data-model.md`):** cada `Pasivo` es un libro de un único ámbito (`'hogar'` o `'personal'`). Un `PagoDeDeuda(tipo = 'abono')` desde una cuenta personal de un miembro (`owner_tipo = 'miembro'`) a un pasivo con `ambito = 'hogar'` aporta **completo** (`$106.299`) al dueño del medio; a un pasivo con `ambito = 'personal'` aporta **`$0`**; y desde `Cuenta común · Hogar` (`owner_tipo = 'hogar'`) **no hay aporte individual**. El reparto FIFO solo asigna el abono a las cuotas y cargos de ese libro, **no** decide el aporte. Si una transferencia cubre un libro del hogar y uno personal de la misma tarjeta física, se registran dos `PagoDeDeuda` separados (uno por `pasivo_id`).
4. **Control de duplicado de cuota y de sobrepago real (I20):**
   - **Duplicado enlazado al mismo `cuota_id` (rechazo duro):** si la `Cuota` ya tiene un `PagoDeDeuda(tipo = 'abono')` activo con ese `cuota_id` cubriendo la cuota completa (índice único parcial `(cuota_id)` donde `cuota_id IS NOT NULL`, `tipo = 'abono'` y `eliminado_en IS NULL`, además de la validación FIFO del mismo lote; §3.10 de `docs/data-model.md`), la app **rechaza el pago** con la alerta accesible **`▲ Posible pago duplicado`**, incluso si el pasivo aún tiene saldo causado pendiente (no hay excedente que dividir). **No se puede confirmar ni dividir en `abono + saldo_a_favor`**: la única salida es **Cancelar** (y revisar los pagos existentes) o registrarlo como un **pago distinto sin `cuota_id` (adelanto)**, sujeto al tope del saldo causado a la fecha.
   - **Sobrepago real (monto mayor que el saldo causado a la fecha):** el **único tope** de un `abono` es el **saldo causado a la fecha del pago**, antes de aplicarlo: capital pendiente más interés y otros costos ya causados y pendientes, **sin** interés ni costos futuros (§3.10 y §8 de `docs/data-model.md`; en este ejemplo del `2026-11-25`, `$306.299`). Si el monto supera ese saldo causado y dejaría el **saldo derivado** del `Pasivo` en `< $0`, la app **rechaza el guardado automático** y muestra el aviso accesible **`▲ Posible pago duplicado o sobrepago`**. La división **`abono + saldo_a_favor`** aplica **únicamente a este sobrepago real** y solo con **confirmación explícita**: el usuario puede **Cancelar** o confirmar la división en el mismo lote atómico en un **`PagoDeDeuda(tipo = 'abono')` hasta el tope** (si el saldo causado es `> $0`) y un **`PagoDeDeuda(tipo = 'saldo_a_favor')` solo por el excedente** (nunca como `CostoFinanciero`). Si el saldo causado ya estaba en `$0`, solo se crea el `saldo_a_favor` por el excedente. El `saldo_a_favor` **no reduce capital ni costos, no se aplica retroactivamente y no cuenta como aporte mientras no cubra un cargo**; en un pasivo `'hogar'`, aporta cuando cubre un cargo futuro (en el mes de ese cargo, si salió de un medio de miembro), y en un pasivo `'personal'` nunca aporta.
5. Al confirmar un pago válido el `2026-11-25` (`Confirmar pago ($106.299)`), la app persiste en un lote atómico:
   - **`CostoFinanciero` cargado al pasivo ligado a la cuota:** `tipo = 'interes'`, `pasivo_id = Visa ••4521`, `cuota_id = cuota-1`, `medio_de_pago_id = null`, `monto = 6299`, `fecha_causacion = 2026-11-25` (ya existe con `origen = 'calculado'` desde el alta del plan; si el usuario editó el monto contra el extracto, se actualiza/crea en este lote con `origen = 'manual'`). Suma `$6.299` al balde aparte *Costo financiero* y, como ya está causado al `2026-11-25`, integra el saldo causado previo al pago (`$300.000 + $6.299 = $306.299`).
   - **`PagoDeDeuda`:** `tipo = 'abono'`, `pasivo_id = Visa ••4521`, `cuota_id = cuota-1`, `medio_de_pago_id`, **`monto = 106299`** (`$100.000` de capital + `$6.299` de interés ya causado y cargado al pasivo), **`fecha = 2026-11-25`**, `registrado_por`. Cubre el cargo completo de la cuota dentro del tope único (`$306.299`), baja el saldo derivado del pasivo de **`$306.299`** a **`$200.000`** (el capital aplicado sigue siendo exactamente **`$100.000`**) y **nunca** suma al consumo.
   - En el cálculo **DERIVADO** de *Balance de pareja*: como el pasivo tiene `ambito = 'hogar'`, el abono de **`$106.299`** suma como aporte individual de **Camila** **solo si se paga desde una cuenta personal** (`owner_tipo = 'miembro'`, ej. `Nequi · Camila`); si se paga desde **`Cuenta común · Hogar`** (`owner_tipo = 'hogar'`), **no hay aporte individual** (salida del fondo común). FIFO actualiza el estado de `cuota-1` a `pagada`.

### 3. Crear una nueva tarjeta, crédito o deuda (con tasa opcional y plan inicial o desembolso)

1. Desde **Obligaciones del mes**, el usuario toca **`+ Pasivo`** / **`+ Agregar tarjeta, crédito o deuda`**.
2. Selecciona `Pasivo.tipo` y su único `Pasivo.ambito` (`'hogar'` por defecto; si es `'personal'`, exige `owner_tipo = 'miembro'` y queda inmutable con hechos vinculados):
   - **Tarjeta de crédito (`tarjeta`):** titular obligatorio = un `Miembro` (fase 1). Pide `dia_corte`, `dia_pago`, `cupo` informativo opcional y saldo inicial opcional (`origen = 'saldo_inicial'`). Una tarjeta **no** admite planes `origen = 'desembolso'`. Si una misma tarjeta física se usa para gastos del hogar y personales, lleva **dos libros** (dos `Pasivo` separados con los mismos últimos 4 dígitos).
   - **Crédito bancario (`credito`):** titular obligatorio = un `Miembro` (fase 1). Pide `entidad`, `referencia` opcional y plan de capital: **`saldo_inicial`** (si es deuda previa que ya existía) o **`desembolso`** (si es un préstamo en efectivo nuevo cuyo giro financiará compras vinculadas vía `Compra.financiada_por_pasivo_id`).
   - **Deuda (`deuda`):** pasivo informal o no bancario (ej. `Préstamo remodelación cocina`, acreedor externo texto libre). Permite elegir dueño **`Miembro` u `Hogar`**, con plan **`saldo_inicial`** o **`desembolso`**.
3. En **Tasa de interés (opcional)** viene **`Sin tasa` preseleccionado por defecto** (`tasa_tipo = null, tasa_ppm = null`).
   - Si el usuario cambia a **`% E.A.`** o **`% M.V.`**, muestra la equivalencia exacta (`MV = (1 + EA)^(1/12) − 1`, `EA = (1 + MV)^12 − 1`), guardando la tasa en `tasa_ppm` (partes por millón) y redondeando solo el interés final al peso.
4. En **Plan de capital (`PlanDeCuotas` con `origen = 'saldo_inicial'` o `'desembolso'`)**:
   - Elige si es **`saldo_inicial`** (deuda previa; no sirve para vincular compras nuevas) o **`desembolso`** (capital de préstamo en efectivo en `Credito`/`Deuda`; las compras que gastan ese efectivo apuntan con `Compra.financiada_por_pasivo_id` sin crear otro plan ni sumar capital).
   - Ingresa `capital` en COP, **`fecha_inicio`** (fecha del saldo inicial o del giro, hoy por defecto) y `sistema` con **`sin_calendario` preseleccionado por defecto** (sin inventar cuotas ni fecha de primera cuota; entra en FIFO en su `fecha_inicio`). Si el usuario conoce el calendario, puede elegir `capital_fijo` o `cuota_fija` y completar `n_cuotas` y `fecha_primera_cuota`.
5. Al tocar **`Guardar pasivo`**, crea el `Pasivo`, su subtipo (`Tarjeta`/`Credito`/`Deuda`) y el `PlanDeCuotas` (`saldo_inicial` o `desembolso`) con sus `Cuota` en un solo lote atómico.

### 4. Tarjeta con pago libre cada mes

1. Una tarjeta nueva activa **Pago libre cada mes** por defecto. Cada mes se muestra su vencimiento (`dia_pago` ajustado al último día del mes) y **ningún monto inventado**: antes del pago queda pendiente (o vencida después del vencimiento), y cualquier abono la marca pagada para ese mes.
2. En **Tarjeta nueva en modo libre**, el bloque de saldo se titula **Deuda a la fecha** y solo pide monto y fecha. El origen y la forma de pago no aplican. La tasa se guarda como dato y la app no calcula intereses con ella.
3. **Actualizar saldo** ajusta la deuda al saldo del banco, arriba o abajo, sin crear compra, costo ni aporte. La hoja muestra el saldo actual, el saldo según el banco, la diferencia (`Sube $120.000` o `Baja $120.000`) y la ayuda "No cuenta como compra ni como gasto.".
4. **Registrar pago** de una tarjeta libre no ofrece "Pagar todo". El monto va primero, luego quién paga, el medio, la fecha y el **Mes que pagas** (anterior, el mismo y siguiente de la fecha). "Contar como gasto del mes" empieza apagado porque las compras ya contaron en su fecha.
5. Si el pago supera la deuda registrada, no se divide: un aviso pide **Actualizar saldo** primero. Con una fecha pasada el aviso dice "El 2 dic la deuda registrada era $X. Actualiza el saldo para continuar.". La hoja abre con el saldo actual más el excedente y usa la fecha del pago; lo ya escrito en el pago se conserva.
6. Una compra con una tarjeta libre **sube la deuda** de la tarjeta, no crea cuotas ni intereses y cuenta una sola vez en Gastos, en su fecha. La compra rápida, el escaneo y la recompra de mascotas ocultan las cuotas y muestran "Suma a la deuda de la tarjeta."; `/compra/cuotas` no se abre para esa tarjeta.

### 5. Editar una obligación

1. Desde el menú de la obligación, **Editar** abre `/obligaciones/editar/:pasivoId`. El tipo y el ámbito se muestran como una línea de solo lectura: una obligación con hechos no cambia de ámbito.
2. Se pueden cambiar nombre, titular, corte y día de pago, últimos 4, cupo, tasa y el interruptor **Pago libre cada mes**. No hay campo de saldo en esta pantalla: eso es **Actualizar saldo**.
3. **Guardar cambios** queda deshabilitado hasta que algo cambia. Solo se envían las claves modificadas con el `seq` con el que abrió el formulario. Si la obligación cambió en otro dispositivo, se avisa "La obligación cambió en otro dispositivo: vuelve a abrirla." y lo escrito no se pierde.

## Casos borde y manejo de errores

| Caso borde / error | Comportamiento esperado |
| --- | --- |
| **Intento de pagar dos veces la misma cuota (mismo `cuota_id`)** | Al detectar un `PagoDeDeuda(tipo = 'abono')` activo previo con el mismo `cuota_id` que ya cubre la cuota completa (único parcial `(cuota_id)` y validación FIFO, I20), **rechaza** el pago con alerta **`▲ Posible pago duplicado`**: muestra fecha, monto y quién la pagó. **No se puede confirmar ni dividir en `abono + saldo_a_favor`** (aunque el pasivo aún tenga saldo causado). La única salida es **Cancelar** o registrarlo como un **pago distinto sin `cuota_id` (adelanto)**, sujeto al tope del saldo causado a la fecha. |
| **Sobrepago real (monto mayor que el saldo causado a la fecha del pago)** | Regla de tope único y saldo nunca negativo (I20): el tope del `abono` es el **saldo causado a la fecha del pago** (capital pendiente + interés y costos ya causados y pendientes, sin interés ni costos futuros; ej. `$306.299` el `2026-11-25`). Si el monto supera ese saldo causado y dejaría el saldo derivado del `Pasivo` `< $0`, se rechaza el guardado automático con aviso **`▲ Posible pago duplicado o sobrepago`**. La división **`abono + saldo_a_favor`** aplica **solo a este caso** y únicamente con confirmación explícita en el mismo lote: **`PagoDeDeuda(tipo = 'abono')` hasta el tope** (si es `> $0`) y **`PagoDeDeuda(tipo = 'saldo_a_favor')` solo por el excedente** (nunca como `CostoFinanciero`). El `saldo_a_favor` no reduce capital ni costos ni suma como aporte hasta aplicarse a un cargo posterior en un pasivo `'hogar'` (en uno `'personal'` nunca aporta). |
| **Pago parcial de una cuota (ej. `$60.000` de `$100.000`)** | El estado derivado por FIFO queda en `◐ Parcial ($60.000 de $100.000)` y mantiene `$40.000` pendientes en la agenda del mes. Un pago parcial no lleva `cuota_id`. |
| **Pago mayor al capital de la cuota (adelanto sin sobrepasar el saldo causado a la fecha)** | Permitido (`tipo = 'abono'`, sin `cuota_id` cuando es un pago distinto sobre un pasivo cuya cuota ya está cubierta): cabe dentro del tope del saldo causado a la fecha, reduce el saldo derivado del `Pasivo` y el reparto FIFO cubre cuotas/cargos pendientes siguientes sin tocar la `Compra` original. El aporte lo define `Pasivo.ambito` (completo si es `'hogar'`, `$0` si es `'personal'`); FIFO no decide el aporte. |
| **Pasivo sin tasa (`Sin tasa`, opción por defecto)** | En *Registrar pago*, `CostoFinanciero` aparece vacío con ayuda: `"Este pasivo está en Sin tasa. Ingresa intereses o comisiones solo si tu extracto los cobra"`. |
| **Obligación recurrente (ej. Arriendo o EPM)** | Al pagarla se crea una `Compra` con `obligacion_id` y `periodo = 'AAAA-MM'` en su categoría (`Arriendo` o `Servicios`). Único `(obligacion_id, periodo)` impide pagarla dos veces en el mismo mes. |
| **Deuda del hogar vs crédito bancario** | Un crédito bancario en fase 1 siempre tiene `owner_tipo = 'miembro'`. El préstamo de la cocina del hogar se crea como `Pasivo.tipo = 'deuda'` con `owner_tipo = 'hogar'` y `Deuda.acreedor` en texto externo. |
| **Obligación vencida** | Sube al bloque superior con badge `▲ Vencida hace N días` (icono + contraste AA + texto). La mora real se registra como `CostoFinanciero(tipo='mora')`. |

## Diagrama de flujo

```mermaid
flowchart TD
    A["Abrir Obligaciones del mes"] --> B["Derivar Consumo real, Capital cuotas (pagado vs pendiente) y Costo financiero"]
    B --> C{"Accion del usuario"}
    C -- "Nuevo pasivo" --> D["Elegir Tarjeta/Credito (miembro) o Deuda (miembro/hogar), ambito unico (hogar/personal) y Sin tasa por defecto"]
    D --> E["Configurar saldo inicial o desembolso si aplica: PlanDeCuotas (capital, fecha_inicio, sin_calendario por defecto)"]
    E --> F["Guardar Pasivo + subtipo (+ PlanDeCuotas/Cuota) en lote atomico"]
    C -- "Registrar pago" --> I["Abrir detalle de Cuota u Obligacion"]
    I --> J["Elegir MedioDePago de origen y revisar capital + CostoFinanciero"]
    J --> K{"Es Obligacion recurrente o Pasivo?"}
    K -- "Obligacion (Arriendo/Servicios)" --> P["Crear Compra(obligacion_id, periodo) en su Categoria"]
    K -- "Cuota de Pasivo" --> L1{"cuota_id ya cubierta por un abono completo?"}
    L1 -- Si --> M1["Rechazar: Posible pago duplicado (no se puede confirmar ni dividir; cancelar o registrar pago distinto sin cuota_id)"]
    M1 -- Cancelar --> A
    M1 -- "Registrar pago distinto sin cuota_id" --> L2
    L1 -- No --> L2{"Monto supera saldo causado a la fecha?"}
    L2 -- Si --> M2["Rechazar guardado automatico: Posible pago duplicado o sobrepago (solo sobrepago real)"]
    M2 -- Cancelar --> A
    M2 -- "Confirmar division explicita" --> O2["Mismo lote: PagoDeDeuda(tipo='abono') hasta el tope causado + PagoDeDeuda(tipo='saldo_a_favor') solo por el excedente"]
    L2 -- No --> O["Lote: CostoFinanciero(pasivo_id, cuota_id, medio=null) si se ajusta + PagoDeDeuda(tipo='abono', fecha=2026-11-25, monto=$106.299)"]
    O --> R["Recalcular saldo y FIFO de cuotas + aporte individual solo si Pasivo hogar y cuenta personal ($0 desde Cuenta comun o pasivo personal)"]
    O2 --> R
    P --> R
```

## Datos del dominio que toca

Nombres canónicos alineados con `docs/data-model.md` y [docs/decisiones-2026-11-22.md](../decisiones-2026-11-22.md).

| Entidad / Concepto | Tipo | Operación | Campos principales | Regla aplicada |
| --- | --- | --- | --- | --- |
| **`Pasivo`** (+ `Tarjeta` / `Credito` / `Deuda`) | Hecho (tabla replicada) | Lectura / Escritura | `id`, `tipo` (`'tarjeta' \| 'credito' \| 'deuda'`), `nombre`, `ambito` (`'hogar' \| 'personal'`, default `'hogar'`), `owner_tipo` (`'miembro' \| 'hogar'`), `owner_miembro_id`, `tasa_tipo` (`null` default), `tasa_ppm`, `activo`; `Tarjeta` (`dia_corte`, `dia_pago`, `cupo`); `Credito` (`entidad`, `referencia`); `Deuda` (`acreedor`) | Cada `Pasivo` es un libro de un único `ambito` (inmutable con hechos vinculados; `'personal'` exige `owner_tipo = 'miembro'`). Fase 1: `Tarjeta` y `Credito` solo `owner_tipo = 'miembro'`; `Deuda` admite `'miembro'` u `'hogar'`. `Sin tasa` es el default. Nunca guarda saldo. |
| **`PlanDeCuotas`** | Hecho (tabla replicada) | Lectura / Escritura | `id`, `pasivo_id`, `origen` (`'compra' \| 'saldo_inicial' \| 'desembolso'`), `compra_id`, `fecha_inicio`, `capital`, `sistema`, `n_cuotas`, `fecha_primera_cuota`, `tasa_tipo`, `tasa_ppm` | `origen = 'compra'` para consumo financiado; `'saldo_inicial'` para deuda previa; `'desembolso'` para el capital de un préstamo en efectivo en `Credito` o `Deuda` (no `Tarjeta`), al que apuntan compras vía `Compra.financiada_por_pasivo_id` sin crear otro plan. |
| **`Cuota`** | Hecho (tabla replicada) | Lectura / Escritura | `id`, `plan_id`, `numero`, `fecha_vencimiento`, `capital` | No guarda intereses ni estado. Su estado se deriva por FIFO. |
| **`PagoDeDeuda`** | Hecho (tabla replicada) | Lectura / Escritura | `id`, `pasivo_id`, `medio_de_pago_id`, `cuota_id` (nullable), `tipo` (`'abono' \| 'saldo_a_favor'`, default `'abono'`), `monto`, `fecha`, `nota`, `registrado_por` | Nunca suma al consumo. El `abono` al vencimiento (`2026-11-25`) que cubre la cuota 1/3 con interés ya causado es por el cargo completo (`$106.299 = $100.000` capital + `$6.299` interés cargado al pasivo) y baja el saldo de `$306.299` a `$200.000`. Único parcial `(cuota_id)` donde `cuota_id IS NOT NULL`, `tipo = 'abono'` y `eliminado_en IS NULL`: un segundo pago enlazado a una cuota ya cubierta se rechaza como posible duplicado (no se puede confirmar ni dividir; solo cancelar o registrar un pago distinto sin `cuota_id`, sujeto al tope). El **único tope** de un `abono` es el saldo causado a la fecha del pago (sin interés ni costos futuros, saldo nunca `< 0`, I20); solo un sobrepago real que supere ese tope admite, con confirmación explícita, dividirse en `tipo = 'abono'` hasta ese tope y `tipo = 'saldo_a_favor'` solo por el excedente. El aporte individual es por el abono completo solo si `Pasivo.ambito = 'hogar'` y se paga desde una cuenta personal (`owner_tipo = 'miembro'`); desde `Cuenta común · Hogar` (`owner_tipo = 'hogar'`) o hacia un pasivo `'personal'` no hay aporte individual (`$0`). FIFO solo asigna cuotas/cargos. `saldo_a_favor` no aporta hasta aplicarse a un cargo posterior del hogar. |
| **`CostoFinanciero`** | Hecho (tabla replicada) | Lectura / Escritura | `id`, `tipo` (`'interes' \| 'cuota_manejo' \| 'seguro' \| 'mora' \| 'comision' \| 'gmf' \| 'otro'`), `monto`, `fecha_causacion`, `pasivo_id`, `medio_de_pago_id`, `cuota_id`, `origen` (`'calculado' \| 'manual'`), `registrado_por` | Balde aparte (no es una `Categoria`); su ámbito derivado es `ambito(costo)` (heredado de su cuota/pasivo, o `'hogar'` si es pago directo). El interés ligado a `cuota_id` siempre se carga al pasivo (`pasivo_id` presente, `medio_de_pago_id = null`), entra al saldo causado en su `fecha_causacion` (ej. `2026-11-25`) y se cubre con `PagoDeDeuda`. Interés exacto E.A.→M.V., redondeado solo al peso. |
| **`Obligacion`** | Hecho (tabla replicada) | Lectura / Escritura | `id`, `nombre`, `categoria_id` (ej. `Arriendo`, `Servicios`), `monto_estimado`, `dia_vencimiento`, `periodicidad`, `mes_inicio`, `medio_sugerido_id`, `activa` | Plantilla de cobro recurrente que no es deuda. Al pagarla se crea `Compra(obligacion_id, periodo)` con único `(obligacion_id, periodo)`. |
| **Saldos, estado de cuotas, estado de obligaciones, capital pagado vs pendiente, totales del mes** | **DERIVADO (nunca guardado)** | Solo lectura calculada | `saldo(Pasivo)`, `estado_fifo(Cuota)`, `estado_mes(Obligacion)`, `capital_cuotas_pagado`, `capital_cuotas_pendiente`, `costo_financiero(mes)` | Siempre calculados en el dispositivo desde los hechos. Ninguna columna ni tabla persiste saldos, totales ni estados. |

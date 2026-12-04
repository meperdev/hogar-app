---
name: MeperHome
description: PWA para las finanzas de un hogar compartido, en pesos colombianos.
colors:
  primary: "#0f5c48"
  primary-deep: "#0a4636"
  primary-soft: "#e3f3ee"
  indigo: "#2d4387"
  amber: "#8a4b00"
  danger: "#a61c1c"
  danger-deep: "#8a1616"
  danger-soft: "#fceaea"
  ink: "#161e1b"
  ink-soft: "#4a5752"
  canvas: "#dfe4df"
  background: "#f3f5f2"
  surface: "#ffffff"
  surface-soft: "#eaeeea"
  border: "rgba(22, 30, 27, 0.08)"
  border-strong: "rgba(22, 30, 27, 0.16)"
  visor: "#121c18"
typography:
  display:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "36px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.035em"
  large-title:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  row-title:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.45
  amount-hero:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "34px"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.02em"
rounded:
  control: "12px"
  card: "16px"
  ticket: "20px"
  sheet: "24px"
  full: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  base: "16px"
  section: "24px"
  page: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
    padding: "16px"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "10px 14px"
    height: "44px"
---

# Sistema de diseño: MeperHome

## Overview

**Estrella creativa: "La casa ordenada".** La app se siente como una casa en orden: cada cosa en su sitio, sin ruido y sin decoración que no use. El objetivo no es impresionar en una captura, sino resolver una tarea doméstica en pocos toques, en un teléfono, con una mano y con datos reales.

La identidad se conserva: verde primario, lienzo claro, español colombiano, los cuatro núcleos y la misma arquitectura de información. La elevación viene de la precisión. Espaciado consistente de 4/8, una sola escala tipográfica, superficies que declaran borde o sombra (nunca las dos), y movimiento corto y funcional. La app es una PWA instalada en el teléfono; el escritorio no es un caso de primera clase.

**Características clave:**

- Primero el teléfono: 320 a 430 px, modo standalone, áreas seguras y teclado.
- Componentes reutilizables en `src/ui/sistema/`; ninguna pantalla inventa su propio botón, lista o campo.
- Refinamiento, no rediseño: se mantiene el sistema de color y la estructura de pantallas.
- Una sola superficie de marca por pantalla raíz (`SuperficieMarca`) como momento firma; el resto queda en blanco y quieto.
- Los montos se muestran con `Monto` o `MontoDisplay` y `tabular-nums`; siempre enteros en COP. Los dólares van aparte, con `MontoUsd`/`CampoMontoUsd`, `US$` y dos decimales; nunca se suman a una cifra en pesos.
- La carga muestra la geometría del contenido con esqueletos, nunca un texto de "cargando".

## Colors

Paleta sobria sobre lienzo claro. El verde primario es el único acento de acción; el índigo marca información y deuda, el ámbar advierte sin bloquear y el rojo queda para lo destructivo.

### Primary

- **Verde casa** (`--color-hogar-primario`, #0f5c48): botones primarios, enlaces, foco, indicador de navegación y estados positivos.
- **Verde profundo** (`--color-hogar-primario-fuerte`, #0a4636): texto sobre superficies claras cuando el verde normal no alcanza contraste.
- **Verde suave** (`--color-hogar-primario-suave`, #e3f3ee): fondo de la pestaña activa, chips seleccionados y tintes de selección.

### Secondary

- **Índigo deuda** (`--color-hogar-indigo`, #2d4387): etiquetas de abono, costos financieros y avisos informativos.
- **Ámbar aviso** (`--color-hogar-ambar`, #8a4b00): avisos sin conexión y advertencias que no impiden continuar.
- **Rojo peligro** (`--color-hogar-peligro`, #a61c1c): acciones destructivas, errores y saldos vencidos.
- **Acento cálido** (`--color-hogar-acento-claro`, #ffd9a8): solo sobre superficies de marca, para la cifra de variación del mes.

### Neutral

- **Tinta** (`--color-hogar-tinta`, #161e1b): texto principal.
- **Tinta suave** (`--color-hogar-tinta-suave`, #4a5752): metadatos, ayudas y texto secundario.
- **Lienzo** (`--color-hogar-lienzo`, #dfe4df): color de fondo del documento antes de montar la app.
- **Fondo** (`--color-hogar-fondo`, #f3f5f2): superficie de las pantallas.
- **Superficie** (`--color-hogar-superficie`, #ffffff): tarjetas, listas y hojas.
- **Superficie suave** (`--color-hogar-superficie-suave`, #eaeeea): campos deshabilitados, esqueletos y fondos de fila.
- **Borde** (`--color-hogar-borde`, `rgba(22, 30, 27, 0.08)`) y **borde fuerte** (`--color-hogar-borde-fuerte`, `rgba(22, 30, 27, 0.16)`): hairlines de listas y contorno de campos.
- **Visor** (`--color-hogar-visor`, #121c18): superficie del visor de cámara en Escanear; nunca un hex suelto en `className`.

### Named Rules

**La regla del acento único.** El verde primario marca solo la acción principal de la pantalla. Si dos elementos compiten por él, uno deja de ser primario.

## Typography

**Display y cuerpo:** Geist variable, autoalojada en `public/fonts/` (woff2, `font-display: swap`) con respaldo `system-ui`. Sin dependencia npm.

**Carácter:** una sola familia para todo. La jerarquía sale del tamaño y el peso, no de mezclar fuentes. El peso máximo de la interfaz es 600.

### Hierarchy

- **Cifra display** (600, 36 px, 1, -0.035em; 28 px bajo 360 px; 48 px en tinta): `MontoDisplay` en la superficie de marca, con el `$` a 0.5em alineado a la altura de mayúsculas.
- **Título grande** (600, 30 px, 1.15, -0.025em): el `h1` de las pestañas raíz, con un subtítulo de un solo dato a 13 px y el navegador de mes al final de la misma fila.
- **Título compacto del encabezado** (600, 17 px, 1.25, -0.02em): aparece en el encabezado solo cuando el título grande sale de vista; nunca es el `h1`.
- **Cifra hero** (600, 34px, 1.1, -0.02em): el monto que la pantalla existe para mostrar.
- **Título de pantalla** (600, 17px, 1.25, -0.02em): el `h1` del encabezado en rutas de detalle.
- **Título de sección** (600, 17px): `EncabezadoSeccion` nivel `seccion`.
- **Subtítulo de grupo** (500, 13px, tinta suave): `EncabezadoSeccion` nivel `grupo` y fechas de lista.
- **Cuerpo** (400, 15px, 1.5): texto de párrafo, filas y campos.
- **Etiqueta** (600, 13px): etiquetas de campo y metadatos.
- **Micro** (400/500, 12px): ayudas, pies y contadores. Mínimo legible.

Los montos usan `tabular-nums` y la clase `.hogar-cop`. La escala vive en `@theme` como `--text-xs` (12), `--text-sm` (13), `--text-base` (15), `--text-lg` (17), `--text-xl` (20), `--text-2xl` (28) y `--text-3xl` (34).

### Named Rules

**La regla de los 600.** Ningún texto de interfaz pasa de `font-weight: 600`. La jerarquía se gana con tamaño, color y espacio.

**La regla de la cifra.** Un monto se escribe una vez por pantalla en tamaño hero. El resto baja a `md`, `lista` o `sm`.

**La regla de las dos cifras.** Los pesos y los dólares nunca se suman ni comparten una cifra: cada deuda se muestra con `Monto` o `MontoUsd`, un total en dólares va aparte con `US$` y dos decimales, y ningún componente acepta una moneda por la otra.

## Layout

Una sola columna de contenido con clave de 16 px a cada lado y 24 px entre secciones (`.hogar-main`). En teléfono ocupa el ancho completo; desde 768 px se centra en una columna de 640 px (`.hogar-shell`) sobre el mismo lienzo, sin marcos ni sombras de teléfono. La navegación inferior se mantiene a cualquier ancho.

El espaciado solo usa pasos de 4 u 8 px. La escala práctica es 4, 8, 12, 16, 24 y 32. Los grupos internos van juntos (8–12 px) y las secciones se separan (24 px).

La acción principal vive en una barra inferior fija (`.hogar-action-bar`) que respeta `env(safe-area-inset-bottom)` y se retira cuando el teclado está abierto. El encabezado respeta el área segura superior y `100dvh` evita el salto de la barra de direcciones en iOS.

### Named Rules

**La regla PWA primero.** El caso de prueba es un teléfono instalado, en vertical, de 320 a 430 px. Tablet es secundario y escritorio no recibe una navegación propia.

**La regla de la clave.** Todo el contenido empieza en la misma línea vertical de 16 px; las listas sangran hacia adentro, no hacia afuera.

## Elevation & Depth

Sistema híbrido y explícito: las superficies de lista son planas con borde de 1 px; las superficies flotantes llevan sombra y ningún borde. Nunca se declaran las dos en el mismo elemento.

### Shadow Vocabulary

- **Elevación 1** (`--elev-1`, `0 1px 2px rgba(16, 24, 20, 0.06)`): elemento seleccionado o elevado sobre su fila.
- **Elevación 2** (`--elev-2`, `0 8px 24px -8px ...`): barra de acción, menús y notificaciones.
- **Elevación 3** (`--elev-3`, `0 24px 48px -16px ...`): hojas inferiores y diálogos.

### Named Rules

**La regla de la sombra o el borde.** Un elemento declara una sola elevación: hairline si es una lista, sombra si flota. La tarjeta fantasma (borde más sombra ancha) está prohibida.

**La regla del radio.** Las tarjetas van de 12 a 16 px (`--radius-control`, `--radius-card`); el ticket de invitación usa `--radius-ticket` (20 px); las hojas usan `--radius-sheet` (24 px); `full` queda para chips, píldoras y avatares.

**La regla de la selección.** Un control seleccionado no usa anillos fraccionarios: conserva su borde de 1 px en primario y suma una sombra interna de 1 px del mismo primario (borde entero de 2 px), con tinte primario suave y check donde hay espacio. Aplica a `ChipSeleccion`, `ChipComercio`, pagadores, `TileSeleccion` y `TarjetaSeleccion`. `TarjetaMedio` conserva su propio anillo entero porque es un artefacto de tarjeta. Las filas de `Lista`/`FilaLista` son la excepción: se seleccionan con un tinte único (`color-mix(in oklab, primario 6 %, white)`) a todo el ancho, sin borde, y la lista lo recorta a sus esquinas; `aria-pressed` sigue en el control.

## Motion

Solo existen estos momentos; nada se revela al hacer scroll ni se anima porque sí.

- **Cifra display:** `MontoDisplay` interpola del valor visible al nuevo en 320 ms ease-out cuando el valor cambia dentro de la misma vista (registrar una compra, pagar una cuota); con `prefers-reduced-motion` cambia de inmediato. Al cambiar de mes o de ámbito la cifra nueva se pinta en el mismo commit, sin interpolación (`claveVista`).
- **Dona:** el segmento elegido mantiene opacidad plena y el resto baja al 35 % en 200 ms.
- **Título grande:** al salir de vista, el título compacto del encabezado entra con opacidad y 4 px de desplazamiento en 180 ms; con movimiento reducido el cambio es inmediato.
- **Hojas y diálogos:** el panel entra opaco en 220 ms subiendo desde el borde inferior (`--ease-sheet`) y sale en 150 ms. Nunca se desvanece al abrir: la página no se ve a través de la superficie. El velo se atenúa en 150 ms con una curva de opacidad simple (no la expo de movimiento), así que cada frame muestra un paso del velo en vez de saltar de golpe; entra y sale con la misma duración que la salida del panel, así nunca queda un fondo oscuro sin panel. La capa se desmonta al terminar la animación del panel.
- **Pestañas raíz:** cambian sin animación de entrada; solo las rutas de detalle empujadas (con botón atrás) entran con 120 ms de opacidad.
- **Tarjeta de medio seleccionada:** elevación de 2 px con su anillo.

## Shapes

Esquinas suaves y predecibles: 12 px en controles (botones, campos, chips rectangulares), 16 px en tarjetas y listas agrupadas, 24 px en hojas inferiores. Los avatares de marca son circulares o cuadrados redondeados al 24 %. Las tarjetas de medio de pago conservan la proporción ISO 1.586 con radio de 14 px.

No hay barras de color en un borde, ni franjas laterales, ni recortes geométricos decorativos. La separación entre filas es una hairline de 1 px que empieza en la línea del texto (`clasesSeparadorFila`), no un borde a todo lo ancho.

## Components

Todos los componentes viven en `src/ui/sistema/` (un archivo por componente, barril en `index.ts`). Se usan tal cual; una pantalla no reimplementa su propio botón, campo o lista.

### Botones

- **Shape:** radio de control (12 px), altura 44 px en `md` y 36 px en `sm`, con área táctil de al menos 44 px.
- **Primary:** fondo primario sólido, texto blanco, sin degradado ni brillo interno. Es la única acción principal de la pantalla.
- **Hover / Focus:** cambio de color nombrado y anillo de foco de 2 px con desplazamiento de 2 px. `active` escala a 0.97 en 150 ms.
- **Secondary / Ghost:** `secundario` es superficie con borde; `fantasma` es solo texto; `peligroSuave` es rojo sobre rojo suave.
- **`Boton`**: `variante`, `tamano`, `icono`, `cargando` (spinner y `aria-busy`), `anchoCompleto`.
- **`BotonEnlace`**: el mismo botón como enlace de router (`to`).
- **`BotonIcono`**: control de solo icono, exige `etiqueta` (nombre accesible).
- **`BotonIconoEnlace`**: igual, para navegación.
- **`BotonEliminar`**: icono de papelera y etiqueta o solo icono con `etiqueta`. Siempre abre una confirmación.

### Campos

- **`Campo`**: etiqueta, ayuda y error con `aria-describedby` e `aria-invalid` cableados; recibe el control como hijo. Publica su etiqueta para que los controles personalizados titulen su superficie.
- **`Entrada`**: input de texto sobre los tokens de campo, 16 px (evita el zoom de iOS) y 44 px de alto.
- **`Selector`**: botón sobre los tokens de campo (valor + chevron) que recibe `opciones` y abre una `HojaInferior` con `role="listbox"`; filas de opción de al menos 48 px con check en la elegida, flechas/Home/End/Enter, Escape y retorno de foco. Nunca un popup del sistema. La etiqueta del `Campo` titula la hoja; los textos largos se truncan con elipsis en el disparador y se ven completos en la hoja.
- **`CampoMontoCop`**: entrada de dinero con formato de miles y valor entero.
- **`CampoMontoUsd`**: entrada de dólares con `inputMode="decimal"`, coma decimal y dos decimales como máximo; no reagrupa mientras se escribe, así el caret no salta. Mismos tokens de campo que `CampoMontoCop` y nunca se usa para pesos.
- **`TarjetaSeleccion`**: casilla de verificación como tarjeta; la casilla nativa sigue visible.
- **`Interruptor`**: checkbox nativo con `role="switch"`, tamaños `sm` y `md`, skin en `styles.css`.
- **`FilaInterruptor`**: etiqueta, ayuda, información opcional y switch, con el switch dentro de un objetivo de 44 px. Reemplaza las filas de interruptor locales.
- **`Casilla`**: fila de checkbox de al menos 44 px con etiqueta y ayuda; reemplaza los checkboxes crudos.
- **`ControlSegmentado`**: botones `aria-pressed` con pulgar deslizante para 2–4 opciones excluyentes.
- **Foco:** los campos usan UN solo tratamiento visual (borde primario + anillo suave de 3 px, radio intacto). El contorno global de `:focus-visible` se desactiva en `input`, `select` y `textarea` para no apilar un segundo borde; botones y enlaces conservan el anillo visible.

### Listas y encabezados

- **`Lista`**: una tarjeta con `role="list"`, borde de 1 px y separadores internos.
- **`FilaLista`**: fila de al menos 56 px con `titulo`, `meta`, `icono`, `valor`, `accion`, `pie` (bloque extra dentro de la superficie pulsable, p. ej. una barra), `pieCompleto` (la barra ocupa el ancho de la fila, debajo del título y del monto, así todas terminan en el mismo borde derecho), `sangriaSeparador` (sangría de la hairline hasta la línea del texto cuando no hay icono), `chevron`, `alinear`, `seleccionado` y `to`/`onClick`.
- **`clasesSeparadorFila`**: geometría compartida del separador para filas que no usan `FilaLista`.
- **`EncabezadoSeccion`**: título con `ayuda` (justo después de la etiqueta), `valor` y `accion` opcionales; nivel `seccion` o `grupo`; `id` para `aria-labelledby`.
- **`Estado`**: punto de 6 px y texto para estado real (`activo`, `pendiente`, `vencido`, `neutro`).
- **`Insignia`**: solo etiquetas categóricas reales, nunca decorativas.
- **`BarraProgreso`**: barra sólida con `role="progressbar"`, sin franjas.
- **`Desplegable`**: `details`/`summary` accesible con chevron SVG; `plano` cuando vive dentro de una tarjeta.
- **`Carrusel`**: scroller horizontal con scroll-snap y fundido de borde solo del lado que desborda.
- **`AsaReordenar`**: asa de arrastre con nombre accesible y objetivo de 44 px para listas reordenables.

### Datos y avatares

- **`Monto`**: cifra COP entera con `$` atenuado en `lg`/`hero`; tamaños `sm`, `lista`, `md`, `lg`, `hero`; tonos `neutral`, `positivo`, `negativo`, `acento`, `claro` (tinta blanca sobre superficie de marca).
- **`MontoUsd`**: cifra en dólares sobre el tipo opaco `CentavosUsd`, con prefijo `US$`, coma decimal y siempre dos decimales (`US$350,00`); mismos tamaños y tonos que `Monto` y `tabular-nums`. Nunca se usa para pesos.
- **`MontoDisplay`**: cifra de portada (36 px, 28 px bajo 360 px, o 48 px), `$` a 0.5em alineado a la altura de mayúsculas, `tabular-nums` y tracking -0.035em. Anima del valor visible al nuevo en 320 ms ease-out con `requestAnimationFrame`, siempre como entero COP; nunca anima al montar y con `prefers-reduced-motion` cambia de inmediato. Tonos `claro` (superficie de marca) y `tinta`.
- **`FilasDato`**: pares clave/valor como `dl` real con un solo borde derecho para los valores; `variante="columnas"` reparte los datos en columnas iguales para el pie de la superficie de marca (hairline entre columnas); `total` enfatiza la fila.
- **`AvatarMarca`**: logo de marca en tile (24/28/32/40, círculo o cuadrado redondeado).
- **`AvatarMiembro`**: iniciales y el color de identidad del miembro (S10.5): primario para el primero, indigo para el segundo, ámbar y peligro después, según su posición en el hogar (`indice`). `tono="claro"` pinta la variante para superficie de marca y el anillo queda a cargo de quien lo envuelve.
- **`colorMiembro`**: única fuente de la paleta de miembros (`solido`, `claro`, `tinta`, `avatar`); la usan avatares, la barra de balance y los chips de pagador. Los dos primeros claros son los del mock aprobado (#7fe0b8, #8fa8ff).
- **`PilaAvatares`**: avatares superpuestos de 36 px (32/40) con anillo de 2 px en el color de la superficie, recorte con `maximo` y cupo `+N`; se anuncia como una sola imagen con el nombre de todos los miembros.
- **`BarraSegmentada`**: pista proporcional de 8 o 10 px con separación de 2 o 3 px y extremos redondeados; el ancho de cada parte descuenta los huecos, así la última siempre termina en el borde derecho, y se pinta junto con las cifras (sin transición de ancho: animar layout deja la pista alcanzando montos que ya cambiaron). Es la pista de estados de Obligaciones y la barra de aportes de Balance.
- **`Chips`**: `Chip` (pill estático) y `ChipSeleccion` (chip seleccionable con avatares/iconos opcionales, check y la regla de selección del sistema).
- **`TileSeleccion`**: tile de icono sobre etiqueta para grillas de categoría, con la misma regla de selección.
- **`SelectorMarca`**: muestra el logo actual y abre una hoja para buscar otro. Siempre ofrece "Automático, según el nombre" y "Sin logo". Para agregar una marca: una fila en `src/ui/marcasCatalogo.ts` y su PNG de 96x96 en `public/logos`. La `clave` de una marca publicada nunca cambia, porque queda guardada en la base de datos.
- **`ChipComercio`**: chip de comercio con `AvatarMarca` de marca, tinte primario suave al seleccionar y el borde interno primario (sin anillo fraccionario).
- **`TarjetaMedio`**: tarjeta de medio de pago, variantes `normal` (168 px, proporción ISO) y `mini` (40×26); conserva su anillo primario entero de 2 px.

### Superficie de marca y dona

- **`SuperficieMarca`**: el momento firma de una pantalla raíz. Radio 24 px, degradado tonal del primario (155°, 78 % primario+blanco al inicio, 70 % primario+negro al final), un brillo interno de 1 px (`inset 0 1px 0 rgb(255 255 255 / 0.14)`), una luz radial suave arriba a la derecha y una sola sombra con el color de la marca. Padding 20 px; texto blanco, secundario `rgb(255 255 255 / 0.72)` y hairlines `rgb(255 255 255 / 0.12)`. `as` permite `section` para nombrarla.
  - Los controles que viven dentro usan la piel translúcida (`bg-white/12`, texto blanco): `Boton` secundario/fantasma, el disparador de `AyudaInfo` y `Desplegable`, sin props extra en la pantalla.
  - **Regla: una sola `SuperficieMarca` por pantalla raíz** y ninguna otra superficie de color. Por pantalla se elige un único movimiento (la cifra, la dona, la barra) y el resto queda blanco y quieto.
  - El hero de cada pestaña raíz: Gastos (cifra + dona + delta), Obligaciones ("Por pagar en <mes>" + pista de 3 estados pagado/pendiente/vencido + leyenda en 3 columnas iguales + pie Consumo real / Capital / Costo financiero; si los ítems abiertos no tienen monto, el hero pasa a "Pagado en <mes>" con el total pagado, la línea "N por pagar" y sin pista ni leyenda; si solo algunos no tienen monto, conserva "Por pagar en <mes>" y agrega "M sin valor" a la línea; nunca muestra "$0 por pagar" con algo abierto; un `ControlSegmentado` "<Mes> | Deuda abierta" encima cambia el contenido de la misma superficie al saldo abierto a hoy, con pista y leyenda de 2 partes "Con cuotas" / "Sin cuotas", y oculta el `NavegadorMes`. Las dos vistas comparten celda de grid, así la superficie no cambia de alto, y la inactiva queda `inert`), Balance ("Aportes de <mes>" + barra de 10 px en el color claro de cada miembro + una fila por miembro con avatar de 40 px y anillo blanco + pie "Fondo común usado") y Mascotas ("Gasto en mascotas" + "N alertas" + tiles de mascota que filtran la despensa y marcan con un punto la que tiene un insumo por acabarse). Hogar usa la superficie como hero de identidad: pila de avatares, nombre y rol, y las dos acciones rápidas en botones blancos translúcidos.
- **`Dona`**: dona genérica de segmentos proporcionales con extremos redondeados y separación de 2 px; `tamano` (caja, 104 px por defecto; 76 px bajo 360 con anillo de 8), `anillo`, `activo` (atenúa el resto al 35 % en 200 ms) y un slot central. Con una categoría elegida muestra su nombre y porcentaje; sin elección nombra la categoría más grande (como el mock), y bajo 360 deja solo el porcentaje y únicamente cuando hay una elegida. Los segmentos se pueden seleccionar con clic y teclado. Mantiene el inset de 6 px del mock aprobado dentro de su caja, así el anillo respira a cualquier tamaño.- **`TituloGrande`**: `h1` de 30 px con subtítulo de un dato y slot final (el navegador de mes) alineado al borde inferior del bloque. Es el único `h1` de la pantalla; el título compacto del encabezado queda `aria-hidden` y aparece con opacidad y 4 px de desplazamiento (180 ms) cuando el título grande sale de vista (`IntersectionObserver` sobre el contenedor que hace scroll). El `h1` de cada pestaña raíz es su etiqueta de navegación (Gastos, Obligaciones, Balance, Mascotas) y el subtítulo lleva el dato del mes: así el título cabe en una línea junto al navegador de mes. Cuando el título no cabe en esa fila (bajo 390 px con un nombre largo), toma la línea completa y el navegador baja a la derecha.
- **`NavegadorMes`**: paso de mes compacto (`‹ Noviembre ›`) que nunca parte el texto, con áreas táctiles de 44 px y nombres accesibles "Mes anterior"/"Mes siguiente"; muestra el año solo cuando el periodo no es el año en curso. Reemplaza a `SelectorMes` en las pestañas raíz; `SelectorMes` queda para rutas de detalle.

### Superficies flotantes

- **`Panel`**: tarjeta plana sobre superficie con borde de 1 px (sin sombra).
- **`HojaInferior`**: hoja inferior en móvil y diálogo centrado desde 768 px; trama de foco, Escape, clic en el velo, bloqueo de scroll y retorno de foco.
- **`DialogoConfirmacion` + `useConfirmacion`**: confirmación de toda acción destructiva, nombrando el objeto y con una frase de consecuencia. El foco inicial cae en la acción segura (Cancelar), nunca en la destructiva; Escape también cancela.
- **`MenuAcciones`**: menú anclado con `role="menu"`, flechas, Escape, iconos por ítem y la acción destructiva al final en color de peligro.

### Estados

- **`EsqueletoLinea` / `EsqueletoBloque` / `EsqueletoCirculo`**: primitivas con shimmer; con `prefers-reduced-motion` quedan estáticas. Dentro de `SuperficieMarca` el shimmer cambia a blanco al 10 % para conservar la geometría del hero sobre la superficie de marca.
- **`EsqueletoLista` / `EsqueletoTarjeta`**: composiciones que copian la geometría del contenido cargado.
- **`EstadoVacio`**: icono, título, una frase y una acción opcional (`onClick` o `to`).
- **`Aviso`**: mensaje en bloque con variante (`primario`, `indigo`, `ambar`, `peligro`) e icono; `role="alert"` cuando es un error.

### Rendimiento percibido

- **Vistas en caché:** cada controlador conserva el último snapshot crudo de su puerto y expone `vistaEnCache(...)` síncrono. Cambiar de mes o de ámbito deriva la vista de ese snapshot y no vuelve al puerto, así que la pantalla se pinta en el mismo commit y no parpadea el esqueleto.
- **Revalidación silenciosa:** una recarga en segundo plano (eventos de datos, `recargar()` explícito o snapshot con más de 30 s de antigüedad) compara la vista nueva con la que está en pantalla y solo re-renderiza si cambió. Nunca limpia la vista ni muestra esqueleto si ya hay contenido.
- **Pestañas:** una pestaña raíz no refetchea al montarse ni al volver; el encabezado y la navegación no se remontan (`main#contenido[tabindex=-1]` conserva el contrato de foco y de scroll al inicio).
- **Barras:** `BarraProgreso` lleva su valor en el ancho pintado, sin transición de `width` (animar layout deja la barra "alcanzando" cifras que ya cambiaron).
- **Superposiciones:** el velo y el panel salen juntos en 150 ms, la capa deja de recibir toques en cuanto empieza a cerrarse y Escape solo lo atiende la capa superior (un diálogo sobre una hoja no cierra la hoja).
- **Listas:** las piezas caras (`DonaCategorias`, `ListaCategoriasGasto`, `ListaMovimientosGasto`) están memoizadas y su agrupación por día se calcula una vez por lista, no por render.

### Patrones

- **Carga:** un esqueleto con la geometría de lo que va a llegar; nunca un cuadro con la palabra "cargando". El texto de carga existe solo para lectores de pantalla (`sr-only`).
- **Destructivo:** `BotonEliminar` abre `DialogoConfirmacion` con el nombre del objeto ("¿Eliminar «Obra cocina»?", una frase de consecuencia, Cancelar / Eliminar). Archivar y reactivar no son destructivos y no confirman.
- **Listas:** `Lista` + `FilaLista`; encabezados de día o grupo con `EncabezadoSeccion` nivel `grupo`. Cuando la fila lleva un marcador de color, va en una columna fija de 10 px y el título, el metadato y la barra comparten la misma línea de texto (columna más 12 px).
- **Hojas:** `HojaInferior` para editar sin salir de la pantalla; la barra de acción queda dentro de `pie`.
- **Menús:** `MenuAcciones` para acciones secundarias; nunca una pila de botones por fila.
- **Invitación:** hero tonal de la misma familia que `TarjetaMedio` (degradado del primario con `color-mix` en oklab, brillo interno de 1 px, texto blanco, radio de ticket 20 px), avatares de miembros más un cupo "+", y el enlace creado como ticket con nombre del hogar, vigencia y acciones de compartir/copiar con iconos. Las invitaciones pendientes son `Lista` + `FilaLista` con `Estado` y cancelación confirmada.
- **Dinero:** `Monto` para toda cifra; el valor es un entero en COP y nunca se cuenta dos veces una compra a cuotas.
- **Ritmo de pantalla raíz:** el hero es el único momento; 32 px entre el hero y la primera sección y 24 px entre secciones, con listas blancas y quietas debajo.
- **Compra rápida:** no lleva `SuperficieMarca` (su firma son las tarjetas de medio). La tarjeta del monto es blanca, con la mini tarjeta del medio y "Monto" a la izquierda, un solo chip de cuotas/Contado a la derecha, la cifra de 48 px en tinta a la derecha con una línea primaria mientras se escribe y el comentario elegido como una sola línea recortada debajo.

## Do's and Don'ts

### Do

- **Do** usar los componentes de `src/ui/sistema` antes de escribir clases a mano.
- **Do** mantener una sola acción primaria por pantalla.
- **Do** probar a 320, 390 y 768 px antes de dar una pantalla por terminada.
- **Do** escribir en español colombiano, en sentence case, con la acción en el verbo.
- **Do** hacer que un error diga qué pasó y qué hacer a continuación.
- **Do** declarar el foco visible: anillo de 2 px primario con 2 px de desplazamiento en botones y enlaces; en campos, borde primario más anillo suave de 3 px (un solo tratamiento).
- **Do** mantener los montos como enteros en COP y con `tabular-nums`.
- **Do** usar `Selector` para toda elección de una lista; nunca un `select` nativo.

### Don't

- **Don't** declarar borde y sombra en el mismo elemento.
- **Don't** usar degradados en botones, texto con degradado ni brillos internos.
- **Don't** usar barras de color en un borde lateral, franjas repetidas ni puntos de estado decorativos.
- **Don't** poner antetítulos (eyebrows), numeración decorativa ni subtítulos que repitan el título.
- **Don't** usar glifos de texto como iconos; todo icono sale de `Iconos.tsx`.
- **Don't** usar guiones largos ni dos puntos para unir dos oraciones.
- **Don't** encadenar estados con "·" más allá del dato que la persona necesita.
- **Don't** usar `font-weight` 800/900, `transition-all`, `rounded-2xl` ni radios de tarjeta fuera de los tokens.
- **Don't** usar anillos de selección fraccionarios (`ring-[1.5px]`): la selección usa borde entero de 2 px con sombra interna de 1 px.
- **Don't** escribir `<input>` crudos (texto, número, fecha, checkbox, radio) ni `role="switch"` fuera de `src/ui/sistema`; usa `Entrada`, `Casilla` o `Interruptor`.
- **Don't** usar `<select>` nativo ni colores hexadecimales en `className` fuera de `sistema/` y `marcas.tsx`.
- **Don't** usar `text-[12|13|15|17|20|28|34px]`: esos pasos ya son tokens (`text-xs`…`text-3xl`).
- **Don't** pintar más de una `SuperficieMarca` por pantalla raíz ni sumarle otra superficie de color: la jerarquía se gana con una sola pieza y el resto en blanco.
- **Don't** poner el `h1` en el encabezado cuando la pantalla usa título grande: el `h1` es el título grande y el del encabezado es decorativo (`aria-hidden`).

### Reglas automáticas

`src/ui/sistema/reglasDiseno.test.ts` recorre `src/ui/**/*.tsx` (sin tests) y falla si encuentra:

- `font-extrabold` o `font-black`.
- `transition-all`.
- `repeating-linear-gradient`.
- Glifos de texto usados como iconos (`← → ‹ › ✓ ✕ × ▾ ▲ ◷ ℹ ✉ ↗ ⋮⋮`).
- La palabra "Cargando" como texto visible (se permite en `sr-only` y `aria-label`).
- `bg-gradient-to-` dentro de un `<button>`.
- Cualquier import desde `ComponentesBase` (el archivo ya no existe).
- `shadow-[` y una clase `border` en el mismo elemento (la sombra interna de selección `shadow-[inset_…]` sí se permite: es parte del borde).
- `rounded-2xl` o `rounded-[20px]` (el ticket de invitación usa `--radius-ticket`).
- Guion largo (`—`) en el texto.
- Una flecha `→` después del texto de un enlace.
- `<input>` de texto, número, fecha, checkbox o radio, y `role="switch"`, fuera de `sistema/` (el campo hero de `CampoMonto` tiene una excepción comentada).
- `<select>` nativo fuera de `sistema/`.
- `text-[12|13|15|17|20|28|34px]` en cualquier archivo de `src/ui`.
- Colores hexadecimales en `className` fuera de `sistema/` y `marcas.tsx`.
- `ring-[1.5px]` en cualquier archivo de `src/ui`.

### Verificación visual

1. Levantá el modo demo (datos ficticios, sin Supabase): `VITE_DEMO=1 npx vite --port 5230 --strictPort`.
2. Capturá las rutas con el script de captura del proyecto. No vive en el repositorio: es un script de Playwright que recibe `<baseUrl> <carpeta-salida> <ruta...>` y corre contra Chromium, por ejemplo `node <script>.mjs http://localhost:5230 <carpeta-salida> /compra /gastos /obligaciones /balance /mascotas /hogar`. Toma 320, 360, 390, 430 y 768 px, en viewport y a página completa.
3. Para ver la carga, levantá otro puerto con `VITE_DEMO_DELAY_MS=2500` (por ejemplo 5231) y capturá a los 5–6 segundos, cuando la pantalla ya montó su esqueleto.
4. Compará cada captura final contra la línea base y revisá 320, 390 y 768 px antes de cerrar la tarea. Un desborde horizontal se mide con `document.documentElement.scrollWidth - window.innerWidth`, que debe ser 0.

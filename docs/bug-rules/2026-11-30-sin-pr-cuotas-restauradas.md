# Las cuotas volvían a tres al salir de la pantalla

## Síntoma

Al volver de la pantalla de cuotas, el borrador podía mostrar tres cuotas aunque
la persona hubiera elegido una, o aparecía una tarjeta de crédito que nadie
seleccionó.

## Causa

Un efecto reescribía el número de cuotas del borrador compartido y otro elegía de
forma implícita la primera tarjeta de crédito disponible.

## Regla que lo previene

La pantalla de cuotas lee la tarjeta elegida y nunca escribe un valor por
defecto en el borrador compartido. La prueba de Compra rápida abre el flujo de
cuotas, vuelve a una y comprueba que conserva tarjeta, monto y comercio.

## PR

Sin PR todavía.

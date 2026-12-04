# Editar una tarjeta no permitía cambiar su deuda en dólares

- Síntoma: al editar una obligación, el interruptor «También tiene deuda en dólares» no mostraba el campo para cambiar el saldo en dólares. Al crear la tarjeta el campo sí aparecía, así que el saldo solo se podía corregir desde «Actualizar saldo».
- Causa: la decisión de diseño de la función anterior dejó el saldo fuera del formulario de edición («Edit has no balance field»). El interruptor y la validación existían, pero no había ningún control que enviara el nuevo saldo al controlador.
- Prevención (regla / tipo / test): el formulario de edición muestra «Deuda en dólares» con `CampoMontoUsd` cuando el interruptor está encendido, y guarda primero `editarPasivo` y después `actualizarSaldoDolares` solo si el saldo cambió. Las pruebas de `src/ui/obligaciones/Dolares.test.tsx` (S2-S6) cubren el campo precargado y vacío, el orden y los argumentos de las dos llamadas, el guardado de solo saldo, el apagado que descarta lo escrito, los dos fallos y el reintento que no repite la edición con un `seq` viejo, además de tarjeta sin dólares, crédito y deuda.
- PR: pendiente.

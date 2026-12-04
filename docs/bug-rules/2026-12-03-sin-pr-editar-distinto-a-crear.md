# Editar una tarjeta no se parecía a crearla

- Síntoma: en una tarjeta en Pago libre, el formulario de edición no mostraba el panel «Deuda a la fecha» que sí aparece al crearla. El saldo en pesos no se podía corregir desde la edición y el campo de dólares vivía suelto bajo el interruptor.
- Causa: la decisión de diseño de la función anterior dejó el saldo fuera de la edición y agregó un campo suelto solo para dólares. Editar y crear quedaron con dos formas distintas de pedir la misma deuda.
- Prevención (regla / tipo / test): editar reutiliza `CamposSaldoNuevo` en el mismo lugar que crear, con «En pesos» y «En dólares» cuando hay dólares, y guarda en orden `editarPasivo`, `actualizarSaldo` y `actualizarSaldoDolares` con la fecha elegida. Las pruebas S2-S7 de `src/ui/obligaciones/Dolares.test.tsx` fijan el panel, los valores precargados, la fecha no futura, los ceros que no cambian nada, el orden de las llamadas, los fallos con su reintento y que crear, crédito, deuda y las tarjetas fuera de Pago libre sigan igual.
- PR: pendiente.

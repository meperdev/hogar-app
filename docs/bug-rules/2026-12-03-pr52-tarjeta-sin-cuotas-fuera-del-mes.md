# Bug rule: tarjeta con abonos libres fuera del mes

- **Síntoma**: una tarjeta con fecha límite y abonos libres no salía por pagar en ningún mes, y su abono no sumaba en "Pagado". Tampoco se podía editar.
- **Causa**: el mes solo leía cuotas y obligaciones recurrentes. La pantalla no leía el día de pago y no existía una función para editar.
- **Regla / tipo / test que lo previene**:
  - `src/domain/tarjetasMes.test.ts`: la tarjeta aparece cada mes y cada pago cuenta una sola vez, en su fecha.
  - `src/app/controladorObligaciones.test.ts`: total pagado sin doble conteo y tope del pago según la deuda de su fecha y la actual.
  - `src/ui/obligaciones/TarjetasMes.test.tsx`: tarjeta pendiente, pagada, edición y saldo.
  - `supabase/tests/database/29_tarjetas_pago_mensual.sql`: edición, saldo y anulación de una compra ya pagada.
- **PR**: [PR 52](https://github.com/meperdev/hogar-app/pull/52).

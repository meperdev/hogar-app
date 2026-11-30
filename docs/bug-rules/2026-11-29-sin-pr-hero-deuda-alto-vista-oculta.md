# Hero de Obligaciones: la vista oculta imponía su alto

- **Síntoma:** en Obligaciones, al elegir "Deuda abierta", la card verde quedaba con un espacio vacío grande abajo.
- **Causa:** las dos vistas del hero (mes y deuda) comparten la misma celda de grid para pintar una sola superficie de marca. La vista oculta solo se volvía `invisible opacity-0`, así que seguía ocupando alto y la card tomaba el alto de la vista más alta (la del mes).
- **Regla:** la vista inactiva del hero colapsa a `h-0 overflow-hidden`; la card mide lo que mide la vista activa.
- **Test:** `src/ui/obligaciones/Obligaciones.test.tsx`, "cambia la misma superficie a Deuda abierta…": verifica que la vista oculta está colapsada y la activa no, en ambos sentidos.
- **PR:** pendiente (rama `fix/ajustes-visuales`).

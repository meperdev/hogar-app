# Los avisos no se deslizaban ni al entrar ni al cerrar

- Síntoma: la píldora aparecía y desaparecía de golpe. No había forma de deslizarla para cerrarla y el único cierre era la X de 28 px, por debajo del objetivo táctil de 44 px.
- Causa: el componente nunca tuvo gesto (`onPointerDown` ni captura de puntero) y el commit `45d9f87` borró la regla `.hogar-pill-toast { animation: ... }` de `src/styles.css` dejando la clase viva solo dentro del bloque de `prefers-reduced-motion`, así que quedó una clase sin estilo.
- Prevención (regla / tipo / test): gesto de arrastre horizontal con `setPointerCapture`, umbral del 30 % del ancho, retorno elástico si no alcanza y descarte con la salida dibujada por el gesto; animaciones `hogar-aviso-entrar` / `hogar-aviso-salir` en `src/styles.css`. Un test lee la hoja de estilos y falla si la clase o sus `@keyframes` desaparecen ("la píldora declara su animación en la hoja de estilos"), para que ninguna limpieza futura vuelva a dejar la clase huérfana. Tests de gesto: "deslizar la píldora hacia un lado la descarta" y "un arrastre vertical no descarta el aviso".
- PR: pendiente.

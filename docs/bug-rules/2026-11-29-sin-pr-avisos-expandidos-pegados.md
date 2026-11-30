# Un toque en la píldora congelaba todos los avisos para siempre

- Síntoma: al tocar el cuerpo de un aviso, la pila se expandía y ninguno de los avisos volvía a cerrarse solo. En el teléfono, el gesto natural para quitarlos los dejaba pegados hasta pulsar el botón **Apilar avisos**.
- Causa: el cuerpo de la cápsula llamaba a `onAlternarPila` en vez de descartar, y el efecto de `expandido` cancelaba todos los temporizadores sin reprogramarlos: no había tiempo restante guardado ni salida automática.
- Prevención (regla / tipo / test): un reloj por aviso que se puede pausar y reanudar con lo que restaba (`Reloj` con `restanteMs`), pausa por pila expandida, puntero encima, foco dentro y pestaña oculta, y un barrido que reanuda si el elemento bajo el puntero desaparece. El toque ahora cierra. Tests en `src/ui/Notificaciones.test.tsx`: "tocar el cuerpo de la píldora cierra el aviso en vez de expandir la pila" y "expandir pausa los temporizadores y al apilar se reanudan con el tiempo restante".
- PR: pendiente.

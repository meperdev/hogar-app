# Cambiar de modo de ingreso con una solicitud en curso mezclaba los formularios
- Síntoma: si se enviaba la contraseña y se pasaba a "Código por correo" antes de la respuesta, el error de contraseña aparecía en el formulario de código; al revés, un código enviado tarde dejaba el formulario de contraseña bajo "Código de verificación".
- Causa: el selector de modo seguía activo mientras `useAccion` esperaba la respuesta, y la respuesta tardía actualizaba el estado del otro modo.
- Prevención (regla / tipo / test): `cambiarModo` no hace nada mientras hay una solicitud en curso y `ControlSegmentado` acepta `deshabilitado`; `src/ui/RutasFundacion.test.tsx` ("bloquea el cambio de modo mientras una solicitud está en curso") cubre ambos sentidos.
- PR: pendiente (rama `feat/login-contrasena`).

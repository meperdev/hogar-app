# El error de correo inválido aparecía bajo el campo de contraseña
- Síntoma: en el modo contraseña, "Ingresa un correo válido." se mostraba y anunciaba como error del campo de contraseña.
- Causa: el formulario tenía un solo estado de error y solo el campo de contraseña lo mostraba.
- Prevención (regla / tipo / test): la validación de correo lanza `ErrorCorreo` y `useAccion` expone `errorEnCorreo` para asignar el error al campo correcto; `src/ui/RutasFundacion.test.tsx` ("muestra el error de correo inválido en el campo de correo del modo contraseña") lo verifica.
- PR: pendiente (rama `feat/login-contrasena`).

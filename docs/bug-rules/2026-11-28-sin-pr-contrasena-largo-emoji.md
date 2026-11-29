# Cuatro emojis pasaban el mínimo de 8 caracteres de la contraseña
- Síntoma: `🔐🔑🏠💳` se aceptaba como contraseña válida aunque tiene 4 caracteres.
- Causa: `contrasena.length` cuenta unidades UTF-16, y cada emoji ocupa dos.
- Prevención (regla / tipo / test): `definirContrasena` cuenta puntos de código (`[...contrasena].length`); `src/app/fundacion.test.ts` rechaza los cuatro emojis sin llamar al puerto.
- PR: pendiente (rama `feat/login-contrasena`).

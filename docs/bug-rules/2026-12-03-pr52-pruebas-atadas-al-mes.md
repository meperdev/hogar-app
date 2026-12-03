# Bug rule: pruebas atadas al mes en que se ejecutan

- **Síntoma**: el 2026-12-03 fallaban 8 pruebas de Obligaciones, Balance y Mascotas sin ningún cambio en el código.
- **Causa**: los datos de prueba son de noviembre de 2026, pero la pantalla leía la fecha real del equipo.
- **Regla / tipo / test que lo previene**: `Obligaciones.test.tsx`, `Balance.test.tsx` y `Mascotas.test.tsx` fijan la fecha en un `beforeEach` de todo el archivo.
- **PR**: [PR 52](https://github.com/meperdev/hogar-app/pull/52).

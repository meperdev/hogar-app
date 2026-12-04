# Un comercio recibía el logo de otra marca

- Síntoma: "Panadería Hubert" mostraba el logo de Uber.
- Causa: la app buscaba la marca como una parte del texto, y "Hubert" contiene "uber". Además, nadie podía corregir el logo.
- Prevención (regla / tipo / test): en `src/ui/marcasCatalogo.ts`, Uber y Éxito solo se reconocen como palabras completas. Un nombre corto que puede estar dentro de otra palabra va en `palabras`, no en `contiene`. `src/ui/marcas.test.ts` prueba "Panadería Hubert" y otros nombres parecidos a una marca. La persona también puede elegir otro logo o quitarlo.
- PR: pendiente.

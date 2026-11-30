# Una cadena de PRs apilados se mergeó sin llegar a `main`

- Síntoma: la lista de mercado se publicó como seis PRs apilados (#36–#41), cada uno con base en la rama del anterior. Se mergearon todos, pero solo #36 llegó a `main`; #37–#41 quedaron mergeados en las ramas `feat/lista-mercado-*` y `main` no tenía el dominio, los datos, la UI, la migración de recibos ni la cobertura.
- Causa: en GitHub un PR se mergea hacia su rama base. Mergear #36 no re-apunta los PRs siguientes a `main` si la rama base no se borra; mergear cada uno en orden solo los fue juntando en la rama anterior.
- Prevención (regla / tipo / test): capa de prosa, sin verificación automática. Los agentes no abren cadenas de PRs apilados hacia ramas: una entrega grande va en un solo PR hacia `main` con commits revisables por separado, o en PRs independientes que apuntan a `main` y se mergean en orden. Si una cadena es inevitable, cada PR siguiente se re-apunta a `main` antes de mergearlo. Al cerrar una entrega se comprueba que los archivos nuevos existan en `origin/main`.
- PR: #43 (recupera #37–#41 en `main`).

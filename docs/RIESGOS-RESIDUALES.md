# Riesgos residuales — Núcleo constructivo

**Estado:** abiertos. **Ninguno está aprobado ni se considera cerrado.**
**Referencia:** cierre del 2026-11-23 · HEAD `0f6799d` · base Test.

El núcleo está congelado a nivel de desarrollo y pruebas. Congelar significa
«no se rediseña», no «está validado en producción». Cada punto indica qué falta,
por qué importa y qué condición lo cerraría.

---

## A. Pendientes solicitados en el cierre

### A1. Pruebas con usuarios no administradores
- **Qué falta:** ejecutar los flujos con identidad `user` y `arquitecto`.
- **Por qué importa:** todas las pruebas del núcleo se hicieron con identidad
  administradora. La política valida permisos, pero la rama de acceso no
  administrador no se ejerció de extremo a extremo.
- **Cierra con:** una sesión no administradora que prepare escena, planifique y
  genere una etapa, y otra que intente hacerlo fuera de su ámbito y reciba 403.

### A2. Security Scan de Base44
- **Qué falta:** ejecutar el análisis desde la página Security del panel y
  revisar los hallazgos.
- **Por qué importa:** hay funciones con acceso de servicio, archivos privados y
  URLs firmadas; conviene una revisión independiente antes de abrir a clientes.
- **Cierra con:** análisis ejecutado y hallazgos resueltos o justificados.

### A3. Compatibilidad con planes históricos de Producción
- **Qué falta:** revisar las secuencias y planes antiguos de Producción.
- **Por qué importa:** la clasificación de vigencia y el bloqueo de planes
  indeterminados se validaron solo sobre datos de Test. Un plan histórico sin
  versión de escena quedará **bloqueado** por diseño; hay que saber cuántos son
  y decidir si se recompilan.
- **Cierra con:** cambio del editor a Producción y revisión de solo lectura.
  **No se puede hacer desde Test:** ninguna herramienta de esta sesión alcanza la
  base de Producción.

### A4. Revalidación con proveedor real
- **Qué falta:** una generación real de una etapa y de un plan.
- **Por qué importa:** la revalidación previa al envío está verificada por código
  y por su primitiva de cancelación, pero no de extremo a extremo: para verla
  fallar en vivo hace falta un cambio a mitad de vuelo y un proveedor activo.
- **Cierra con:** una generación autorizada con costo controlado y revisión del
  trabajo, el evento de cuota y el resultado.

### A5. Riesgos de concurrencia
- **Qué falta:** decidir si se acepta la ventana de carrera actual.
- **Por qué importa:** no hay operaciones atómicas entre «contar» y «escribir».
  La reserva releyendo el periodo y el reclamo del plan reducen la ventana a
  milisegundos, **no la eliminan**. Dos solicitudes simultáneas pueden pasar
  ambas si la escritura y la relectura se intercalan.
- **Cierra con:** una decisión documentada (aceptar el riesgo con topes
  conservadores, o introducir un mecanismo de exclusión).

### A6. Etapa visual completada frente a obra aprobada
- **Qué falta:** definir si una dependencia debe exigir aprobación explícita.
- **Por qué importa:** hoy una dependencia se satisface con la etapa completada
  **y con su imagen**; la aprobación del plan solo eleva el nivel, no lo exige.
  Si el negocio necesita aprobación previa, es un cambio de una línea que
  **bloquearía todas las etapas actuales**, porque ningún plan está aprobado.
- **Cierra con:** decisión de negocio y, si aplica, migración de aprobaciones.

### A7. Dependencias por `requires` frente al encadenado de imágenes
- **Qué falta:** unificar o declarar la convivencia de los dos órdenes.
- **Por qué importa:** `requires` declara el orden constructivo, mientras la
  generación de etapas encadena cada imagen desde la etapa anterior. Coinciden
  hoy por convención, no por construcción: una plantilla con orden distinto
  produciría imágenes coherentes entre sí pero incorrectas respecto a `requires`.
- **Cierra con:** decidir cuál manda y derivar el otro, o validar la coherencia
  al planificar.

### A8. Privacidad de Home Scan y WorkProof
- **Qué falta:** revisar el acceso a las fotografías, firmas y comprobantes.
- **Por qué importa:** son imágenes de inmuebles y evidencias de trabajo con
  datos de clientes. El núcleo visual usa almacenamiento privado y URLs firmadas,
  pero Home Scan y WorkProof **no se revisaron en este cierre**.
- **Cierra con:** revisión de las reglas de acceso de sus entidades y de sus
  archivos, con una prueba por rol.

---

## B. Detectados en la revisión técnica del núcleo

### B1. El flujo conceptual queda fuera de la política
`visualStudioGenerar` no usa `generationPolicy.js`: no valida plan, escena ni
dependencias, y no revalida antes de enviar. Conserva sus permisos, su trabajo
único por sesión y su reserva. Es una decisión deliberada, no un olvido; si se le
exige la política, hay que decidir primero qué significa «plan» para un render
conceptual.

### B2. La revalidación de etapas no se probó de extremo a extremo
La ruta `visualStudioEtapas:generar` libera la reserva y devuelve la etapa a
pendiente cuando deja de proceder, pero esa rama concreta no se ejercitó: exige
un cambio entre la reserva y el envío. Lo verificado es la primitiva de
cancelación (`markCancelled`) con cuota aislada: libera cuando nada viajó y no
libera cuando el estado remoto es desconocido.

### B3. No hay entidades de inspección ni aprobación de obra
No existen, por decisión explícita. Por eso ningún estado puede leerse como
certificación: la aprobación actual es del render. Cuando se añadan, deberán
declarar por separado qué aprueban y con qué evidencia.

### B4. Producción no se tocó
Ninguna lectura ni escritura sobre Producción en todo el cierre. Cualquier
afirmación sobre su estado requiere cambiar el editor a Producción y repetir la
revisión.

---

## Condiciones antes de publicar

1. A1 — flujo completo con identidad no administradora.
2. A2 — Security Scan ejecutado y hallazgos resueltos.
3. A3 — inventario de planes históricos de Producción y decisión sobre ellos.
4. A4 — al menos una generación real autorizada, con costo controlado.
5. A5 — decisión documentada sobre concurrencia.
6. A6 y A7 — decisión de negocio sobre aprobación y sobre el orden de etapas.
7. A8 — revisión de privacidad de Home Scan y WorkProof.

Ninguna de estas condiciones está cumplida a la fecha de este documento.

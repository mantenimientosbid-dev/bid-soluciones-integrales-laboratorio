# Contrato técnico — Núcleo constructivo de BID Visual Studio AI

**Estado:** congelado a nivel de desarrollo y pruebas en Test. **No publicado.**
**Fecha de cierre:** 2026-11-23 · **Rama:** main

Este documento describe cómo funciona hoy el núcleo constructivo. No propone
cambios: registra lo que existe y lo que deliberadamente no hace. Los pendientes
viven en `docs/RIESGOS-RESIDUALES.md` y no se consideran aprobados.

---

## 0. Ficha de cierre

| Concepto | Valor |
|---|---|
| HEAD definitivo | `0f6799d` — «Refactorizar rutas de generación y restringir ejecución de planes indeterminados» |
| Árbol de trabajo | limpio al momento del cierre |
| Checkpoints recuperables | `0f6799d` (cierre) · `c995442` (política centralizada) · `3893189` (vigencia y sustitución) |
| Base de datos | Test. Producción no se leyó ni se modificó |
| Publicación | sin publicar; la versión viva es anterior a este núcleo |

**Congelado** (no se rediseña en la siguiente fase):

- `shared/renderEngine/validity.js`
- `shared/visualEngine/generationPolicy.js`
- `functions/renderPlanEngine`, `functions/renderPlanExecute`
- `functions/visualStudioEtapas` en su ruta de generación de etapas
- Etiquetas de estado de `components/visualstudio/StageTimeline.jsx`

**Fuera del congelado** (siguen abiertos, se trabajan en la fase de integración
visual y conocimiento constructivo):

- `functions/visualStudioGenerar` — flujo conceptual, no usa la política
- `shared/sceneEngine/*` — preparación, simulación y sincronización de escenas
- `functions/constructionLibrary` — biblioteca versionada de sistemas
- Cualquier entidad de inspección o aprobación de obra: no existe todavía

---

## 1. Sistemas y componentes

La biblioteca constructiva es **versionada e inmutable una vez publicada**.

| Entidad | Papel |
|---|---|
| `ConstructionSystem` | Versión concreta de un sistema. `family_key` agrupa versiones, `system_key` nombra el sistema (muro_tablaroca, barda_block…), `version` la distingue. `status`: borrador (editable) · publicado (inmutable) · archivado (no se ofrece). `is_test` excluye fixtures de la selección operativa. `edit_revision` protege el borrador frente a dos administradores guardando a la vez. `technical_status` declara el estado de revisión, **no** cumplimiento normativo. |
| `ConstructionSystemElement` | Elemento dentro de una versión del sistema (canal, poste, panel, juntas). Declara en qué etapa aparece, en cuál se ve parcial, en cuál queda oculto (`closes_stage_key`) y en cuál se retira (`removed_stage_key`). Ocultarse y retirarse son cosas distintas. |
| `ConstructionComponent` | Pieza reutilizable (panel, perfil, fijación, membrana, acabado, ensamble). Admite `children` para ensamblajes, con `layer_order` de capa. Los parámetros sin documento de respaldo se guardan vacíos y `sin_verificar`: nunca se rellenan con un valor supuesto. |
| `ConstructionTypology` | Catálogo jerárquico (muros → muro divisorio). Ordena y sugiere el sistema por defecto; no impone geometría. |
| `ConstructionRule` | Requisito técnico con parámetro, valor, unidad y condición. `mandatory` sin verificar **bloquea la publicación** del sistema. `verification_status` es explícito: sin_verificar, verificada, rechazada. |
| `TechnicalSource` | Documento que respalda una regla: norma obligatoria, reglamento, especificación de fabricante, recomendación o manual. `version` crea otra fuente, no sobrescribe. Solo una fuente `vigente` puede respaldar una regla verificada. |

Regla de fondo: **una regla no se inventa**. Sin fuente vigente y verificación
explícita, el dato queda marcado como no verificado y no habilita publicación.

---

## 2. Escenas y elementos

| Entidad | Papel |
|---|---|
| `VisualScene` | Escena maestra derivada de una fotografía origen. Lleva `version`, que solo cambia cuando cambia la definición de la escena. |
| `SceneVersion` | Historial de versiones de la escena. |
| `BuildingElement` | Elemento real de la escena: tipo, geometría en coordenadas normalizadas (0–1), dimensiones declaradas o calibradas, material, acabado, etapa en la que aparece y relaciones constructivas con otros elementos. |

Dos decisiones estructurales:

- **La geometría es normalizada**, no en metros. La escala real vive en
  `dimensions` con `measurement_source` (sin_escala · declarada · calibrada) y
  en `measurements` con procedencia y verificación. **Nunca se deducen medidas
  reales de una sola fotografía.**
- **La relación entre elementos es explícita** (`contiene`, `soporta`,
  `unido_a`, `recubre`, `oculta_visualmente`, `depende_de`, `sustituye`,
  `instala_antes_de`, `retira_antes_de`). Las relaciones de orden se validan
  contra ciclos y pares recíprocos antes de aceptarse.

---

## 3. Simulación y preparación

`visualSceneEngine` no genera imágenes: prepara y sincroniza estructura.

- **Preparación** (`auto_prepare`): a partir de las regiones marcadas por el
  usuario y de los elementos declarados del sistema, propone elementos de
  escena de forma **idempotente** — claves estables por huella, de modo que
  repetir la operación no duplica nada. Reporta lo ya existente, los conflictos
  con trabajo manual y los elementos del sistema sin región compatible.
- **Simulación** (`simulate_prepare`): solo administración y solo en Test. No
  escribe: devuelve qué haría.
- **Preparación de prueba** (`prepare_test`): administración, entorno Test
  verificado por cabecera, y escritura confinada a datos de prueba.
- **Sincronización editor ↔ escena**: vista previa y aplicación, con el detalle
  de etapas afectadas. La vista previa no escribe.
- **Lectura**: estados por etapa, reordenamiento de etapas, exportación y
  lectura de escena.

Lógica compartida en `shared/sceneEngine/`: propuesta automática (`autoScene`),
preparación (`prepareScene`), estados constructivos (`states`), relaciones y
dependencias (`relations`, `dependencies`), geometría (`geometry`), sincronización
(`sync`) y contratos (`contracts`). La ruta real y la de prueba comparten el
mismo motor: no hay dos implementaciones que puedan divergir.

---

## 4. Secuencias y etapas

| Entidad | Papel |
|---|---|
| `ConstructionStageTemplate` | Plantilla de etapa por sistema: clave, orden, operación (construct · finish · repair), descripción, `requires` y `optional_requires`. Las plantillas heredadas de la biblioteca plana no tienen `system_id`. |
| `StageSequence` | Secuencia concreta de una sesión. Fija `system_id` y `system_version`: **la secuencia sigue usando esa versión aunque la biblioteca publique otra**. `mode`: final_only o final_stages. |
| `VisualStage` | Etapa real de la secuencia. `status`: pendiente · generando · completado · error. `image_uri` es la referencia privada de su imagen. `stale` y `pending_render` marcan trabajo futuro sin borrar nada. |

Una secuencia de cuatro etapas consume cuatro unidades de cuota, no una.

---

## 5. RenderPlan

El plan es el contrato entre la escena y el proveedor. **No genera nada por sí
solo**: se compila, se revisa, se aprueba y solo entonces se ejecuta.

Contiene, entre otros: `render_plan_id` determinista (huella de las entradas),
`schema_version`, `scene_version` de compilación, etapa y sistema con su versión,
geometría calculada, regiones de intervención y protegidas, estado constructivo
por elemento (visible, instalado físicamente, oculto, retirado), materiales,
restricciones de cámara y visuales, proveedor y modelo, prompt derivado por
secciones, estimación de costo con su base, `approval_status` y estado de
ejecución con su trabajo y evento de cuota.

El compilador (`shared/renderEngine/compiler.js`) valida escena y sistema antes
de construir el plan y devuelve errores y avisos estructurados en lugar de un
plan a medias.

---

## 6. `validity.js` — vigencia

Lógica pura, sin SDK. Clasifica un plan contra la versión vigente de su escena
en seis estados: **vigente · desactualizado · sustituido · histórico · en
ejecución · indeterminado**.

Reglas:

- Un plan solo es vigente si la escena sigue en la versión con la que se compiló.
- **Un plan sin versión de escena registrada queda indeterminado**: se conserva,
  no se declara ejecutable y no se le inventa una versión.
- Un trabajo en cola o en ejecución **nunca se altera**: el proveedor pudo
  recibirlo y su resultado no se corrige retroactivamente.
- Un plan completado o cancelado conserva estado, imagen e historial; solo se le
  anota qué plan lo sustituye.
- El sucesor es el plan más reciente de la misma etapa con versión mayor. El plan
  anterior nunca se borra.

---

## 7. `generationPolicy.js` — política única

Lógica pura. Recibe datos ya cargados y devuelve un veredicto uniforme con
comprobaciones individuales. Se aplica **antes** de reservar cuota o enviar.

**Modos explícitos, nunca mezclados:**

| Modo | Cuándo | Exige |
|---|---|---|
| `plan` | Ejecución de un RenderPlan | Plan vigente, escena y sistema compatibles, dependencias satisfechas, permisos |
| `stage` | Etapa de una secuencia planificada | Un plan **vigente** para esa etapa, sistema compatible, dependencias, permisos |
| `stage_heredada` | Etapa de una secuencia sin planificación | Se permite con aviso. **No se fabrica un plan** |
| `conceptual` | Render conceptual de variante | No requiere plan (fuera de esta política) |

**Dependencias:** se resuelven desde `requires` de la plantilla contra el estado
real de cada etapa. Una dependencia obligatoria se satisface solo con su etapa
**completada y con su propia imagen**; si además su plan está aprobado, sube a
`aprobada`. Una imagen generada en otro sitio no equivale a una etapa
constructiva terminada. `optional_requires` nunca bloquea.

---

## 8. Las tres rutas de generación

Solo tres funciones pueden iniciar una imagen. Cada una declara su modo.

| Ruta | Modo | Validaciones | Momento |
|---|---|---|---|
| `renderPlanExecute` | `plan` — **canónica** | Idempotencia por trabajo, plan aprobado con imagen, estado desactualizado, contrato e integridad, etapa/secuencia/escena, versión de escena, versión de sistema, política, motor y capacidad, cuota secundaria, reclamo, reserva, **revalidación previa al envío** | Antes de reservar y otra vez antes de enviar |
| `visualStudioEtapas:generar` | `stage` / `stage_heredada` | Etapa no completada, secuencia, acceso de escritura, **política antes de cuota**, motor y ruta, cuota secundaria, imagen base, reserva, **revalidación previa al envío** | Antes de reservar y otra vez antes de enviar |
| `visualStudioGenerar` | `conceptual` — **no usa la política** | Acceso de escritura, motor/ruta/máscara, un trabajo activo por sesión, cuota secundaria, reserva | Antes de reservar; sin validación de plan ni revalidación |

**Generación conceptual** produce un render de propuesta sobre la fotografía:
no hay etapa, ni plan, ni dependencias. **Generación de etapas** produce un
estado constructivo intermedio de una secuencia. **Ejecución canónica de
planes** es la única ruta que parte de un plan compilado, aprobado y con estado
constructivo por elemento. Las tres comparten cuota e idempotencia, pero solo las
dos primeras comparten política.

---

## 9. Cuotas e idempotencia

**Cuota** (`shared/visualEngine/usageBudget.js`): una sola bolsa mensual
compartida por todos los perfiles, por mes calendario en `America/Mexico_City`.

- Un periodo (`VisualUsagePeriod`) lleva techo de generaciones, presupuesto
  interno de Replicate, umbral de alerta y contadores.
- Cada solicitud real crea un `VisualUsageEvent`: `reservada` → `enviada` →
  `completada` · `fallida` · `cancelada` · `facturable_desconocida`.
- **Reservar antes de enviar, liquidar después.** Una cancelación solo libera la
  unidad si se sabe que nada viajó al proveedor; si el estado remoto es
  desconocido, la unidad queda como potencialmente facturada y no se reenvía.
- Los periodos y eventos de simulación (`is_test`) no tocan la cuota real.
- La reserva se verifica releyendo el periodo y su posición: reduce la carrera
  entre solicitudes simultáneas, **no la elimina**.

**Idempotencia por ruta:**

- `renderPlanExecute`: el plan guarda su `execution_job_id`. Un segundo intento
  reutiliza el trabajo vivo, rechaza re-ejecutar uno completado y rechaza
  reenviar cuando el estado remoto es desconocido. Un `execution_claim` evita el
  doble clic y una relectura inmediata decide qué solicitud gana.
- `renderPlan`: `render_plan_id` determinista, `idempotency_key` e
  `immutable_input_hash` evitan duplicar el mismo plan con las mismas entradas.
- `visualStudioEtapas`: una etapa completada con imagen devuelve `already_done`
  sin reservar.
- `visualStudioGenerar`: un trabajo activo por sesión.

---

## 10. Semántica de estados

Los estados describen **generación visual**, no ejecución ni validación de obra.

| Estado | Significa | No significa |
|---|---|---|
| `VisualStage.status = completado` | La etapa ya tiene su imagen generada | Que la obra esté ejecutada, medida o aprobada |
| `VisualStage.status = error` | Falló la generación | Un dictamen técnico sobre el sistema |
| `RenderPlan.execution_status = completado` | El plan produjo su imagen | Que el plan sea correcto constructivamente |
| `RenderPlan.approval_status = aprobada` | Una persona revisó y aprobó **el render** | Aprobación de obra ni cumplimiento normativo |
| `RenderPlan.execution_status = desactualizado` | La escena cambió después de compilar | Que el plan esté mal |
| `RenderPlan.execution_status = cancelado` | No se ejecutó ni generó imagen | Que la etapa no exista |

En la interfaz, la etapa completada se muestra como **«Imagen lista»** y el
plan aprobado como **«Plan aprobado»**, con la nota de que los estados no
constituyen validación de la obra.

---

## 11. Lo que el núcleo no hace

- No certifica cumplimiento normativo ni ejecución de obra.
- No deduce medidas reales de una fotografía.
- No inventa versiones, reglas ni valores sin fuente.
- No reenvía a otro proveedor si el asignado falla.
- No borra archivos físicos: la eliminación es lógica y revoca el acceso.
- No altera un trabajo en vuelo ni reescribe un resultado ya obtenido.
- No ofrece inspección ni aprobación de obra: esas entidades no existen todavía.

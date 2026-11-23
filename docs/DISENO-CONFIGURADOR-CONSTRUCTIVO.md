# Diseño técnico — Configurador constructivo universal

**Estado:** diseño. **Nada implementado.** No se modificó el núcleo congelado
(`0f6799d`), ni Producción, ni se generaron imágenes ni se consumieron créditos.

**Objetivo:** que un usuario describa, configure y visualice cualquier trabajo
constructivo —tocadores, burós, muebles de tablaroca y Durock, muros
divisorios y exteriores, plafones, pisos, puertas y vanos, barras y elementos
personalizados— **desde un solo configurador**, no desde una pantalla por
tipología.

---

## 0. Principio rector

Un configurador, un catálogo de campos.

La diferencia entre un buró y un muro no se resuelve con dos formularios, sino
con **un esquema de campos por tipología** que el mismo componente sabe
renderizar. La tipología selecciona un conjunto de campos; el componente no sabe
qué es un buró, solo qué campos mostrar, con qué unidad y con qué procedencia.

Corolario obligatorio: **el conjunto de dimensiones nunca es fijo.** Un plafón
pide área y altura libre; un buró pide ancho, altura funcional y profundidad; un
vano pide ancho de hueco y espesor de muro. Lo que no aplica no se muestra, y
por tanto no puede filtrarse al prompt ni al plan.

---

## 1. Flujo de usuario propuesto

Seis pasos, con posibilidad de volver a cualquiera. Los pasos 1–3 son
obligatorios; 4–6 son opcionales según la tipología.

| # | Paso | Qué decide | Dónde vive hoy |
|---|---|---|---|
| 1 | **Qué vas a hacer** | Operación: construir, acabados, reparar, eliminar | `InterventionPanel` (existe) |
| 2 | **Qué elemento es** | Tipología + uso previsto (interior, exterior, húmedo) | **nuevo** (no existe selector de tipología) |
| 3 | **Cómo se construye** | Sistema versionado + componentes obligatorios y opcionales | `ConstructionFlowPanel` (existe, sin filtrar por tipología) |
| 4 | **Qué medidas tiene** | Campos propios de la tipología, con unidad y procedencia | `InterventionPanel` y `ElementForm` (existen, con medidas fijas) |
| 5 | **Cómo se ve** | Material, color, acabado, referencia visual opcional | `MaterialPicker` (existe) |
| 6 | **Dónde va** | Zona sobre la fotografía (región) | `CanvasEditor` (existe) |

Cierre del flujo: la escena se prepara con el sistema y sus elementos, se
compilan las etapas y se generan. **Ese tramo ya funciona y no se rediseña.**

Orden recomendado en pantalla para móvil: 2 → 6 → 3 → 4 → 5 → 1, porque marcar
la zona antes de pedir medidas reduce el abandono. El paso 1 se propone al
principio pero se puede cambiar al final: es una consecuencia de lo demás.

**Progreso visible:** el configurador muestra qué falta para poder planificar
(tipología, sistema, al menos una medida con procedencia, una zona). Mismo
lenguaje que los avisos que ya existen (`bidaiHints` en `InterventionPanel`).

---

## 2. Componentes de interfaz reutilizables

Auditoría de lo que ya existe. **Siete de los nueve controles necesarios ya
están construidos.**

| Control necesario | Estado | Dónde | Qué se reutiliza | Qué falta |
|---|---|---|---|---|
| Operación / tipo de intervención | **existe** | `InterventionPanel` | Los 4 modos, sus hints y el aviso de que «Eliminar» no lee instrucción | Nada |
| Zona sobre la fotografía | **existe** | `CanvasEditor` + `lib/visualStudio` | Pincel, rectángulo, polígono, borrar, mover; coordenadas normalizadas; máscara por operación | Nada |
| Materiales y acabados | **existe** | `MaterialPicker` | Grupos con color, material personalizado con color | Añadir grupo «Cubiertas» y «Paneles» si el catálogo lo pide |
| Sistema constructivo | **existe** | `ConstructionFlowPanel` | Lista de versiones publicadas con nº de etapas y aviso «sin elementos» | **Filtrar por tipología** y mostrar componentes |
| Preparación de escena | **existe** | `visualSceneEngine` + `ConstructionFlowPanel` | Propuesta idempotente, revisión, confirmar, avisos de ambigüedad | Nada |
| Etapas | **existe** | `StageTimeline`, `StageSelection` | Selección, compilación de plan, generación por etapa | Nada |
| Renders y planes | **existe** | `RenderPlanPanel` | Compilar, revisar, aprobar, ejecutar | Nada |
| Tipo de elemento | **existe, insuficiente** | `ElementForm` (`ELEMENT_TYPES`) | El selector y su catálogo de 13 tipos | **Tipología separada del tipo de elemento** |
| Medidas | **existe, insuficiente** | `InterventionPanel` (3 campos), `ElementForm` (2 campos) | El patrón visual de campo numérico | **Esquema por tipología, con unidad y procedencia** |

**Hallazgo central de la auditoría:** las medidas son hoy un conjunto fijo
(ancho, alto, profundidad) para cualquier trabajo, y `ElementForm` ni siquiera
envía `depth_m`. `BuildingElement.measurements[]` —que ya soporta unidad,
procedencia y verificación— **no lo escribe ningún componente**. `typology_key`
y `component_key` existen en el esquema pero nunca se rellenan.

**Hallazgo de integración:** `ConstructionTypology` y `ConstructionComponent`
**no se usan en ninguna pantalla**. El selector de sistema toma las versiones
publicadas y el formulario de elemento toma `system_key` de las plantillas de
etapa. La biblioteca versionada existe, pero el configurador todavía no la
consulta por tipología.

### Componentes propuestos (mínimos)

| Archivo propuesto | Responsabilidad | Tamaño esperado |
|---|---|---|
| `lib/configurador/typologyFields.js` | Esquema de campos por tipología. Datos, no UI | ~150 líneas |
| `components/visualstudio/configurador/ConfiguradorConstructivo.jsx` | Orquesta pasos, estado y guardado | ~120 líneas |
| `.../configurador/FieldGroup.jsx` | Renderiza un grupo de campos desde el esquema | ~80 líneas |
| `.../configurador/MeasureField.jsx` | Medida con unidad y procedencia | ~60 líneas |
| `.../configurador/TypologyPicker.jsx` | Tipología + uso previsto | ~70 líneas |

`ConfiguradorConstructivo` sustituye el formulario de medidas de
`InterventionPanel` y el cuerpo de `ElementForm`; **no duplica** ninguno de los
dos: ambos pasan a consumir el mismo esquema.

---

## 3. Campos dinámicos por tipología

### 3.1 Tipos de campo del esquema

Cinco tipos cubren todo el catálogo. Cualquier campo nuevo debe ser uno de
estos, no un control a medida.

| Tipo | Forma | Persistencia |
|---|---|---|
| `medida` | número + unidad (m, m², m³, ml, pza) + procedencia | `BuildingElement.measurements[]` |
| `opcion` | lista cerrada de valores | `BuildingElement.technical_meta` |
| `numero` | entero sin unidad (compartimentos) | `BuildingElement.technical_meta` |
| `texto` | texto corto | `BuildingElement.technical_meta` |
| `material` | material del catálogo + acabado | `BuildingElement.material` / `technical_meta` |

Cada campo declara: clave, etiqueta, tipo, unidad, obligatorio, valor por
defecto, ayuda y **tipologías donde aplica**. Un campo que no aplica no se
renderiza.

### 3.2 Catálogo por tipología

Solo se listan los campos propios. Todos comparten tipología, uso previsto,
sistema, materiales y zona.

| Tipología | Campos propios |
|---|---|
| **Buró / tocador** | ancho · altura funcional · profundidad · altura total de composición (opcional) · compartimentos · cubierta (material, espesor, vuelo) · tipo de apoyo · acabado |
| **Mueble de tablaroca / Durock** | ancho · alto · profundidad · entrepaños · espesor de panel · fijación a muro |
| **Muro divisorio** | longitud · altura libre · espesor · altura de plafón · vanos (nº y ancho) |
| **Muro exterior** | longitud · altura · espesor · exposición · aislamiento |
| **Plafón** | área (ancho × largo) · altura libre · tipo de bastidor · luminarias |
| **Piso** | área · espesor de capa · nivel · pendiente |
| **Puerta / vano** | ancho de hueco · altura de hueco · espesor de muro · tipo de marco · sentido de apertura |
| **Barra** | longitud · altura de barra · vuelo · tipo de soporte |
| **Otro** | medida libre (clave + valor + unidad) y descripción |

**Regla de exclusión explícita:** `nicho_vertical` existe **solo** en las
tipologías de muro y tabique. En buró y tocador el campo no se declara, no se
renderiza y no puede llegar al plan. No se resuelve con texto en el prompt: se
resuelve porque el campo no existe para esa tipología.

### 3.3 Procedencia de medidas

Toda medida se guarda con `source`: `declarada` (la dio el usuario),
`calibrada` (derivada de una referencia de escala) o `importada`. Sin
procedencia, la medida **no se considera válida para cotizar** — regla que ya
está escrita en el esquema de `BuildingElement` y que el configurador solo
respeta. El campo de procedencia se muestra junto a la medida, no escondido en
ajustes.

---

## 4. Integración con la biblioteca y el núcleo

Sin motor paralelo. Todo entra por las entidades y funciones existentes.

| Entidad / pieza | Qué aporta el configurador | Cambio requerido |
|---|---|---|
| `ConstructionTypology` | Claves nuevas: `tocador`, `buro`, `mueble_tablaroca`, `barra`… | **Datos**, no esquema: se crean desde la biblioteca |
| `ConstructionSystem` | Versión publicada que corresponde a la tipología | **Datos**: un sistema versionado nuevo |
| `ConstructionComponent` | Piezas del sistema: bastidor, panel, cubierta, tornillería, sellado, acabado | **Datos** |
| `BuildingElement` | `typology_key`, `component_key`, `measurements[]`, `technical_meta`, geometría de la región | **Ninguno de esquema**: los campos ya existen |
| `VisualScene` | Se crea sola al guardar el primer elemento | Ninguno |
| `RenderPlan` | Lo compila el compilador actual desde la escena | Ninguno |
| `ConstructionStageTemplate` | Etapas del sistema nuevo | **Datos** |

**Lo único que cambia en código de backend** es `elementPayload` en
`shared/sceneEngine` (lista blanca de campos de `save_element`) para que acepte
`typology_key`, `component_key`, `measurements` y `technical_meta`. Es una
ampliación aditiva, no un cambio de contrato: los elementos actuales siguen
guardándose igual.

**Intocables, por decisión de este cierre:** `validity.js`,
`generationPolicy.js`, `renderPlanExecute`, la ruta de generación de etapas y el
compilador de planes. El configurador alimenta la escena; la política sigue
decidiendo si se puede generar.

**Uso previsto** (`interior`, `exterior`, `húmedo`, `ambos`) no crea lógica
nueva: filtra qué sistemas se ofrecen, usando `ConstructionSystem.use_scope` y
`ConstructionTypology.applies_to`, que ya existen.

---

## 5. Validaciones necesarias

Cuatro niveles, en este orden.

1. **Del campo:** tipo, unidad y obligatoriedad según el esquema. Una medida
   obligatoria vacía impide avanzar; una opcional vacía no bloquea.
2. **De coherencia interna:** altura funcional ≤ altura total cuando ambas
   existen; profundidad > 0; compartimentos entero ≥ 0; área > 0. **Sin rangos
   normativos**: un mínimo o máximo solo se aplica si existe una
   `TechnicalSource` vigente que lo respalde. Si no, se avisa y no se bloquea.
3. **De biblioteca:** la tipología debe existir y estar activa; el sistema debe
   estar publicado, coincidir con la tipología y no ser de prueba. Un sistema
   sin elementos no impide preparar etapas, pero se advierte —comportamiento que
   ya existe en `ConstructionFlowPanel`.
4. **De escena:** al menos una región válida; geometría en coordenadas
   normalizadas; cobertura de máscara mayor que cero antes de enviar a un motor
   externo —salvaguarda ya implementada en `measureMaskCoverage`.

Los errores se muestran en el paso donde ocurren, no todos al final. Las
advertencias no bloquean el guardado, pero sí se ven antes de planificar.

---

## 6. Primer caso de uso — Buró / tocador con panel cementicio

### 6.1 Campos

| Campo | Clave | Tipo | Unidad | Obligatorio |
|---|---|---|---|---|
| Ancho total | `ancho` | medida | m | sí |
| Altura funcional (plano de trabajo) | `altura_funcional` | medida | m | sí |
| Profundidad | `profundidad` | medida | m | sí |
| Altura total de composición | `altura_total` | medida | m | no |
| Compartimentos | `compartimentos` | número | pza | sí (0 permitido) |
| Cubierta: material | `cubierta_material` | material | — | sí |
| Cubierta: espesor | `cubierta_espesor` | medida | m | no |
| Cubierta: vuelo | `cubierta_vuelo` | medida | m | no |
| Tipo de apoyo | `apoyo` | opción | — | sí |
| Acabado | `acabado` | material | — | sí |

`apoyo`: piso · pared (suspendido) · combinado.

**No existen en este formulario:** `nicho_vertical`, `vano`, `altura_libre`,
`entrepaños`, `pendiente`. Pertenecen a otras tipologías y no se declaran aquí.

### 6.2 Sistema y componentes

Sistema: *mueble ligero de panel cementicio*, versión publicada, `use_scope`
interior o húmedo.

| Componente | Obligatorio | Papel |
|---|---|---|
| `bastidor_perfiles` | sí | Estructura portante |
| `panel_cementicio` | sí | Cuerpo y laterales |
| `cubierta` | sí | Plano de trabajo |
| `tornilleria` | sí | Fijación |
| `sellado_juntas` | sí | Juntas y bordes |
| `acabado_pintura` | no | Acabado final |

### 6.3 Etapas

1. Estructura y fijación · 2. Paneles · 3. Cubierta y compartimentos · 4. Acabado.

`requires` encadenado: 2 requiere 1; 3 requiere 2; 4 requiere 3. Cada elemento
declara en qué etapa aparece, y la cubierta se oculta cuando llega el acabado si
el usuario elige pintarla.

### 6.4 Qué debe ver el usuario

Un formulario de diez campos como máximo, con tres medidas obligatorias y la
procedencia visible en cada una. Sin campos de otras tipologías. Al confirmar:
la escena se prepara con seis componentes, las cuatro etapas quedan listas y la
vista previa del plan muestra el buró sobre la fotografía, con su cubierta y sus
compartimentos.

---

## 7. Plan incremental de implementación

Cinco fases. Cada una deja algo usable y ninguna rompe lo existente.

| Fase | Contenido | Criterio de terminado |
|---|---|---|
| **P0. Datos** | Crear tipologías y el sistema de panel cementicio con sus componentes y etapas, desde la biblioteca | El sistema se publica y `constructionLibrary` lo devuelve |
| **P1. Esquema** | `typologyFields.js` con buró/tocador, muro y «otro» | Prueba unitaria del esquema: ningún campo se repite y cada uno declara unidad |
| **P2. Formulario** | `MeasureField` + `FieldGroup` + `ConfiguradorConstructivo`; sustituyen las medidas fijas | Un buró se guarda con sus diez campos y un muro no ve campos de buró |
| **P3. Biblioteca** | `TypologyPicker`, filtro de sistemas por tipología y uso previsto, componentes visibles | Elegir «buró» solo ofrece sistemas de interior/húmedo con elementos |
| **P4. Cierre** | Ruta conceptual usa el mismo esquema; `elementPayload` acepta los campos nuevos; referencia visual opcional | Un buró completo, de la zona marcada a las etapas preparadas, en Test |

P1–P3 son frontend. P4 toca `shared/sceneEngine` de forma aditiva.

---

## 8. Riesgos y dependencias

1. **El catálogo de tipologías está vacío.** Nada en la app crea
   `ConstructionTypology` hoy: es trabajo de datos previo (P0). Sin él, el
   selector no tiene de dónde elegir.
2. **El esquema en código puede separarse de la base.** Mitigación: el esquema
   se indexa por `ConstructionTypology.key`; si una tipología no tiene esquema,
   cae en `otro` con aviso visible, nunca en blanco.
3. **`technical_meta` no valida en base de datos.** Es un objeto libre: la
   validación vive en el formulario y en `elementPayload`. Se acepta a cambio de
   no migrar el esquema de `BuildingElement`.
4. **`measurements[]` todavía no lo lee nadie.** Ni cotización ni costos. Se
   llena bien desde ahora para no volver a migrar, pero no hay efecto de negocio
   inmediato.
5. **La ruta conceptual queda desalineada hasta P4.** `InterventionPanel` seguirá
   con tres medidas fijas mientras el configurador ya use el esquema.
6. **Móvil.** Diez campos con teclado numérico necesitan la hoja ya existente
   (`bid-sheet-movil`, `--bid-vv-*`, 16 px mínimo). No se inventa otro patrón.
7. **Privacidad de la referencia visual**, si se añade: archivo privado con URL
   firmada, igual que el resto de Visual Studio.
8. **No se toca el núcleo congelado.** Cualquier necesidad de cambio en
   `validity.js` o `generationPolicy.js` que aparezca durante la implementación
   se detiene y se discute, no se resuelve sobre la marcha.

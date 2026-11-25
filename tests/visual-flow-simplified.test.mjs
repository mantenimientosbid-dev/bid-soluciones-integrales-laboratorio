import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const load=p=>readFileSync(new URL(p,import.meta.url),"utf8");
test("configurador sin salida dejó de ser el panel principal",()=>{
 const s=load("../src/pages/VisualStudioSession.jsx");
 assert.ok(!s.includes("<ConfiguradorConstructivo"));
 assert.ok(s.includes("<ObjectPlacementToolbar"));
 assert.ok(s.includes("<CanvasEditor"));
 const design=s.slice(s.indexOf('id="bid-panel-disenar"'),s.indexOf('id="bid-panel-visualizar"'));
 assert.ok(design.indexOf("<EditorToolbar") < design.indexOf("<CanvasEditor"));
 assert.match(design,/<InterventionPanel/);
 const preview=s.slice(s.indexOf('id="bid-panel-visualizar"'),s.indexOf('id="bid-panel-etapas"'));
 assert.doesNotMatch(preview,/<InterventionPanel/);
});
test("se permite una propuesta visual sin inventar medidas",()=>{
 const s=load("../src/components/visualstudio/scene/ElementForm.jsx");
 assert.ok(s.includes("const measurements = conceptual ? []"));
 assert.ok(s.includes("measurement_pending: true"));
 assert.ok(s.includes("const missing = conceptual || contextual ? []"));
 assert.ok(s.includes("Guardar propuesta sin medidas"));
});
test("el panel de objetos explica el camino en móvil",()=>{
 const s=load("../src/components/visualstudio/ObjectPlacementToolbar.jsx");
 assert.ok(s.includes("No necesitas medidas para comenzar"));
 assert.match(s,/onAdd/);
});

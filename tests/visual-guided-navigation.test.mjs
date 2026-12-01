import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { scrollOnPhaseChange } from "../src/lib/visualDesign.js";
const load=path=>readFileSync(new URL(path,import.meta.url),"utf8");
test("cinco pasos únicos y navegación accesible",()=>{
 const nav=load("../src/components/visualstudio/VisualWorkflowNav.jsx");
 assert.deepEqual([...nav.matchAll(/key: "(foto|disenar|visualizar|etapas|resultado)"/g)].map(m=>m[1]),["foto","disenar","visualizar","etapas","resultado"]);
 assert.match(nav,/role="tablist"/);
 assert.match(nav,/aria-selected=\{chosen\}/);
});
test("los procesos no se duplican y paneles permanecen montados",()=>{
 const s=load("../src/pages/VisualStudioSession.jsx");
 for(const name of ["SourceStrip","CanvasEditor","InterventionPanel","VariantsPanel","ConstructionFlowPanel","ProgressPanel","SceneElementsPanel"])
  assert.equal((s.match(new RegExp("<"+name+"\\b","g"))||[]).length,1,name);
 for(const id of ["foto","disenar","visualizar","etapas","resultado"])
  assert.match(s,new RegExp('id="bid-panel-'+id+'"'));
 assert.match(s,/setActiveStep\("disenar"\)/);
});
test("escena en diseñar, render avanzado en etapas; IDs separados",()=>{
 const s=load("../src/pages/VisualStudioSession.jsx");
 const flow=load("../src/components/visualstudio/flow/ConstructionFlowPanel.jsx");
 const advanced=load("../src/components/visualstudio/flow/AdvancedSection.jsx");
 assert.match(s,/<SceneElementsPanel/);
 assert.doesNotMatch(flow,/<SceneElementsPanel/);
 assert.match(flow,/id="bid-advanced-render"/);
 assert.match(advanced,/id=\{id\}/);
});
test("navegar no dispara generación",()=>{
 const nav=load("../src/components/visualstudio/VisualWorkflowNav.jsx");
 assert.doesNotMatch(nav,/renderPlanExecute|onGenerate|UploadPrivateFile/);
});

test("al cambiar de fase vuelve arriba y al quedarse en la misma conserva el desplazamiento", () => {
  const viewport = {
    scrollY: 550,
    scrollTo(x, y) {
      assert.equal(x, 0);
      this.scrollY = y;
    },
  };
  let lastPhase = scrollOnPhaseChange(viewport, "foto", "disenar");
  assert.equal(viewport.scrollY, 0);
  assert.equal(lastPhase, "disenar");

  viewport.scrollY = 430;
  lastPhase = scrollOnPhaseChange(viewport, lastPhase, "disenar");
  assert.equal(viewport.scrollY, 430);

  lastPhase = scrollOnPhaseChange(viewport, lastPhase, "etapas");
  assert.equal(viewport.scrollY, 0);
  viewport.scrollY = 290;
  assert.equal(scrollOnPhaseChange(viewport, lastPhase, "visualizar"), "visualizar");
  assert.equal(viewport.scrollY, 0);
});

import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { ChevronLeft, Loader2, Save, AlertTriangle, CheckCircle2, ExternalLink } from "lucide-react";
import CanvasEditor from "@/components/visualstudio/CanvasEditor";
import ObjectPlacementToolbar from "@/components/visualstudio/ObjectPlacementToolbar";
import { makeObjectRegion, isObjectRegion, transformObjectRegion } from "@/lib/visualObjectPlacement";
import { asPhotoMaskZone, hasUnsavedPhotoGeometry, mergePhotoRegions, objectRegionLabel } from "../../base44/shared/sceneEngine/photoObjects.js";
import EditorToolbar from "@/components/visualstudio/EditorToolbar";
import SourceStrip from "@/components/visualstudio/SourceStrip";
import InterventionPanel from "@/components/visualstudio/InterventionPanel";
import VariantsPanel from "@/components/visualstudio/VariantsPanel";
import ConstructionFlowPanel from "@/components/visualstudio/flow/ConstructionFlowPanel";
import VisualWorkflowNav from "@/components/visualstudio/VisualWorkflowNav";
import SceneElementsPanel from "@/components/visualstudio/scene/SceneElementsPanel";
import AdvancedSection from "@/components/visualstudio/flow/AdvancedSection";
import BeforeAfter from "@/components/visualstudio/BeforeAfter";
import ProgressPanel from "@/components/visualstudio/ProgressPanel";
import {
  renderMaskDataUrl, dataUrlToFile, regionSummary, measureMaskCoverage, normalizeShape,
  OPERATION_LABELS, OPERATION_BY_REGION, REGION_BY_OPERATION,
  operationForRegion, interventionForOperation,
} from "@/lib/visualStudio";
import { useVisualFiles, pickFile } from "@/lib/visualStudioFiles";

function imageSize(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = url;
  });
}

export default function VisualStudioSession() {
  const sessionId = new URLSearchParams(window.location.search).get("id");
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [activeStep, setActiveStep] = useState("foto");
  const [tool, setTool] = useState("pincel");
  const [regionType, setRegionType] = useState("remodelacion");
  const [photoRegions, setRegions] = useState([]);
  const [loadedPhotoId, setLoadedPhotoId] = useState("");
  const [photoLoadError, setPhotoLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [photoObjectRequest, setPhotoObjectRequest] = useState(null);
  const [savingObject, setSavingObject] = useState(false);
  const [canEditObjects,setCanEditObjects]=useState(false);
  useEffect(()=>{
    let active=true;
    base44.auth.me().then(user=>{if(active)setCanEditObjects(user?.role==="admin"||user?.role==="arquitecto")}).catch(()=>{if(active)setCanEditObjects(false)});
    return ()=>{active=false};
  },[]);
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [activeImageId, setActiveImageId] = useState("");
  const [uploadingSource, setUploadingSource] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [savingRegions, setSavingRegions] = useState(false);
  const [savedAt, setSavedAt] = useState("");

  const [operation, setOperation] = useState("finish");
  const [instructions, setInstructions] = useState("");
  const [materials, setMaterials] = useState([]);
  const [measurements, setMeasurements] = useState({ width_m: 0, height_m: 0, depth_m: 0 });
  const [preserve, setPreserve] = useState("");
  const [bidaiLoading, setBidaiLoading] = useState(false);
  const [hints, setHints] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  const [busyId, setBusyId] = useState("");
  const [compare, setCompare] = useState(null);
  const [approveTarget, setApproveTarget] = useState(null);
  const [quoteResult, setQuoteResult] = useState(null);

  // Sincronización herramienta ↔ modo de intervención: una sola fuente de verdad,
  // para que la marca "Demoler" nunca envíe un prompt de acabados.
  const applyRegionType = (type) => {
    setRegionType(type);
    const mapped = operationForRegion(type);
    if (mapped) setOperation(mapped);
  };

  const applyOperation = (op) => {
    setOperation(op);
    const mapped = REGION_BY_OPERATION[op];
    if (mapped) setRegionType(mapped);
  };

  const currentPhotoRef = useRef("");
  const regionSaveRef = useRef(false);

  const { data: session } = useQuery({
    queryKey: ["visual-session", sessionId],
    queryFn: () => base44.entities.VisualSession.filter({ id: sessionId }).then((r) => r[0]),
    enabled: !!sessionId,
  });

  const { data: project } = useQuery({
    queryKey: ["visual-project", session?.visual_project_id],
    queryFn: () => base44.entities.VisualProject.filter({ id: session.visual_project_id }).then((r) => r[0]),
    enabled: !!session?.visual_project_id,
  });

  const { data: images = [] } = useQuery({
    queryKey: ["visual-sources", sessionId],
    queryFn: () => base44.entities.SourceImage.filter({ visual_session_id: sessionId, is_deleted: { $ne: true } }, "-created_date"),
    enabled: !!sessionId,
  });

  const { data: variants = [] } = useQuery({
    queryKey: ["visual-variants", sessionId],
    queryFn: () => base44.entities.VisualVariant.filter({ visual_session_id: sessionId, is_deleted: { $ne: true } }, "-created_date"),
    enabled: !!sessionId,
  });

  const { data: photos = [] } = useQuery({
    queryKey: ["visual-progress", project?.id],
    queryFn: () => base44.entities.ProgressPhoto.filter({ visual_project_id: project.id, is_deleted: { $ne: true } }, "-created_date"),
    enabled: !!project?.id,
  });

  const activeImage = images.find((i) => i.id === (activeImageId || session?.active_source_image_id)) || images[0];
  const photoId = activeImage?.id || "";
  currentPhotoRef.current = photoId;
  const regionsReady = !!photoId && loadedPhotoId === photoId;
  const regions = regionsReady ? photoRegions : [];
  const approvedVariant = variants.find((v) => v.status === "aprobada");
  const finalVariant = approvedVariant || variants[0];

  // Fotografías y renders son privados: se resuelven con URL firmada temporal.
  const { map: fileMap } = useVisualFiles([
    ...(activeImage?.id ? [{ kind: "source", id: activeImage.id }] : []),
    ...(approveTarget?.id ? [{ kind: "variant", id: approveTarget.id }] : []),
    ...(finalVariant?.id ? [{ kind: "variant", id: finalVariant.id }] : []),
  ]);

  useEffect(() => {
    if (!session) return;
    setOperation(OPERATION_BY_REGION[session.intervention_type] || "finish");
    setInstructions((prev) => prev || session.instructions || "");
    if (!activeImageId) {
      setActiveImageId(session.active_source_image_id || "");
    }
  }, [session]);

  useEffect(() => {
    if (!photoId) return;
    let active = true;
    setLoadedPhotoId("");
    setPhotoLoadError("");
    setPhotoObjectRequest(null);
    setSavedAt("");
    setSelectedIndex(-1);
    setUndoStack([]);
    setRedoStack([]);
    const scope = { visual_session_id: sessionId, source_image_id: photoId };
    Promise.all([
      base44.entities.EditRegion.filter(scope, "order_index"),
      base44.entities.VisualScene.filter(scope, "-created_date"),
    ]).then(async ([rows, scenes]) => {
      const scene = scenes.find((item) => !item.is_deleted);
      const elements = scene
        ? await base44.entities.BuildingElement.filter({ visual_scene_id: scene.id }, "created_date", 200)
        : [];
      if (!active) return;
      const zones = rows.map(({ id, type, shape, points, label, photo_object_id }) => ({
        id, type, shape, points: points || [], label: label || "", photo_object_id,
      }));
      setRegions(mergePhotoRegions(zones, elements));
      setLoadedPhotoId(photoId);
    }).catch(() => {
      if (active) setPhotoLoadError("No se pudieron cargar las zonas y los elementos de esta fotografía.");
    });
    return () => { active = false; };
  }, [photoId, sessionId, loadAttempt]);

  const applyRegions = (next, live = false) => {
    if (!regionsReady || savingObject || savingRegions) return;
    if (!live) {
      setUndoStack((s) => [...s, regions]);
      setRedoStack([]);
      setSelectedIndex(-1);
    }
    setRegions(next);
  };

  const addObject = (key) => {
    if (!regionsReady || !canEditObjects || savingObject || savingRegions) return;
    const object = { ...makeObjectRegion(key), photoObjectId: crypto.randomUUID() };
    applyRegions([...regions, object]);
    setSelectedIndex(regions.length);
    setTool("objeto");
    applyRegionType("construccion");
    if (window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() => document.querySelector("#bid-panel-disenar canvas")?.scrollIntoView({ block: "nearest" }));
    }
  };

  const transformSelectedObject = (change) => {
    if (!canEditObjects || !isObjectRegion(regions[selectedIndex]) || savingObject || savingRegions) return;
    const photo = { width: activeImage.width || 1, height: activeImage.height || 1 };
    applyRegions(regions.map((region, index) => index === selectedIndex ? transformObjectRegion(region, change, photo) : region));
    setSelectedIndex(selectedIndex);
    setTool("objeto");
  };

  const selectObject = (index) => {
    setSelectedIndex(index);
    setTool("objeto");
  };

  const configureSelectedObject = (index = selectedIndex) => {
    const region = regions[index];
    if (!canEditObjects || !isObjectRegion(region) || savingObject || savingRegions) return;
    selectObject(index);
    setPhotoObjectRequest({
      key: crypto.randomUUID(),
      photoId,
      photoObjectId: region.photoObjectId || crypto.randomUUID(),
      region,
    });
    requestAnimationFrame(() => document.getElementById("bid-advanced-scene")?.scrollIntoView({ block: "start" }));
  };

  const photoObject = photoObjectRequest?.photoId === photoId
    ? regions.find((region) => region === photoObjectRequest.region
      || (region.photoObjectId && region.photoObjectId === photoObjectRequest.region.photoObjectId)
      || (region.id && region.id === photoObjectRequest.region.id))
    : null;

  const onPhotoObjectSaved = (original, saved, savedPhotoId) => {
    if (currentPhotoRef.current !== savedPhotoId) return;
    setRegions((current) => current.map((region) => region === original ? {
      ...(original.id ? { id: original.id, maskPoints: original.maskPoints || original.points } : {}),
      type: "construccion", shape: saved.geometry.shape, points: saved.geometry.points,
      savedPoints: saved.geometry.points,
      label: objectRegionLabel(saved.typology_key), objectLabel: saved.label,
      elementId: saved.id, photoObjectId: saved.technical_meta.photo_object_id,
    } : region));
    setPhotoObjectRequest(null);
    setUndoStack([]);
    setRedoStack([]);
    toast({ title: "Elemento guardado" });
  };

  const onSceneElementArchived = (elementId, savedPhotoId) => {
    if (currentPhotoRef.current !== savedPhotoId) return;
    setRegions((current) => current.flatMap((region) => {
      if (region.elementId !== elementId) return [region];
      if (!region.photoObjectId) return [{ ...region, elementId: undefined, objectLabel: undefined, savedPoints: undefined }];
      return region.id ? [asPhotoMaskZone(region)] : [];
    }));
    setSelectedIndex(-1);
    setUndoStack([]);
    setRedoStack([]);
  };

  const beginDrag = () => {
    setUndoStack((s) => [...s, regions]);
    setRedoStack([]);
  };

  const undo = () => {
    if (!undoStack.length || savingObject || savingRegions) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((s) => [...s, regions]);
    setUndoStack((s) => s.slice(0, -1));
    setRegions(prev);
  };

  const redo = () => {
    if (!redoStack.length || savingObject || savingRegions) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((s) => [...s, regions]);
    setRedoStack((s) => s.slice(0, -1));
    setRegions(next);
  };

  const deleteSelected = () => {
    if (selectedIndex < 0 || regions[selectedIndex]?.elementId) return;
    applyRegions(regions.filter((_, i) => i !== selectedIndex));
  };

  const uploadFiles = async (files) => {
    setUploadingSource(true);
    try {
      const user = await base44.auth.me().catch(() => null);
      const created = [];
      for (const file of files) {
        // Almacenamiento privado: nunca se genera una URL pública permanente.
        const up = await base44.integrations.Core.UploadPrivateFile({ file });
        const localUrl = URL.createObjectURL(file);
        const dims = await imageSize(localUrl);
        URL.revokeObjectURL(localUrl);
        const record = await base44.entities.SourceImage.create({
          visual_session_id: sessionId,
          visual_project_id: session?.visual_project_id || "",
          client_email: session?.client_email || "",
          file_uri: up.file_uri,
          width: dims.width,
          height: dims.height,
          angle_label: images.length + created.length === 0 ? "Vista principal" : `Ángulo ${images.length + created.length + 1}`,
          captured_by_name: user?.full_name || user?.email || "",
          captured_at: new Date().toISOString(),
          is_original: true,
          version: 1,
        });
        created.push(record);
      }
      queryClient.invalidateQueries({ queryKey: ["visual-sources", sessionId] });
      const first = created[0];
      if (first) {
        setActiveImageId(first.id);
        setActiveStep("disenar");
        await base44.entities.VisualSession.update(sessionId, {
          active_source_image_id: first.id,
          active_source_image_uri: first.file_uri,
          status: session?.status === "captura" ? "edicion" : session?.status,
        });
        queryClient.invalidateQueries({ queryKey: ["visual-session", sessionId] });
        if (project && !project.cover_image_url && !project.cover_image_uri) {
          await base44.entities.VisualProject.update(project.id, { cover_image_uri: first.file_uri });
          queryClient.invalidateQueries({ queryKey: ["visual-project", project.id] });
        }
      }
    } catch (e) {
      setError(e?.message || "No se pudieron subir las fotografías.");
    } finally {
      setUploadingSource(false);
    }
  };

  const saveRegions = async () => {
    if (!activeImage) return { maskUri: session?.mask_file_uri || "", image: null };
    if (!regionsReady || savingObject || regionSaveRef.current) {
      throw new Error("Espera a que termine la operación sobre la fotografía.");
    }
    const pendingObject = regions.findIndex(hasUnsavedPhotoGeometry);
    if (pendingObject >= 0) {
      const message = "Confirma la posición en «Editar y guardar elemento» antes de actualizar la máscara.";
      selectObject(pendingObject);
      throw new Error(message);
    }
    regionSaveRef.current = true;
    setSavingRegions(true);
    try {
      const maskWidth = activeImage.width || 1200;
      const maskHeight = activeImage.height || 900;
      const maskData = renderMaskDataUrl(regions, maskWidth, maskHeight);
      const maskFile = dataUrlToFile(maskData, `mascara-${sessionId}.png`);
      // La máscara también es privada: solo se comparte por URL firmada.
      const up = await base44.integrations.Core.UploadPrivateFile({ file: maskFile });

      await base44.entities.EditRegion.deleteMany({ visual_session_id: sessionId, source_image_id: activeImage.id });
      const maskZones = regions.filter((region) => region.id || !region.photoObjectId || !region.elementId);
      if (maskZones.length) {
        const created = await base44.entities.EditRegion.bulkCreate(maskZones.map((r, i) => ({
          visual_session_id: sessionId,
          source_image_id: activeImage.id,
          client_email: session?.client_email || "",
          type: r.type,
          shape: normalizeShape(r.shape),
          points: r.points,
          label: r.label || "",
          ...(r.photoObjectId ? { photo_object_id: r.photoObjectId } : {}),
          order_index: i,
        })));
        if (currentPhotoRef.current === photoId && Array.isArray(created)) {
          const ids = new Map(created.map((row) => [row.order_index, row.id]));
          const updates = new Map(maskZones.map((region, index) => [region, ids.get(index)]));
          setRegions((current) => current.map((region) => updates.has(region)
            ? { ...region, id: updates.get(region), ...(region.elementId && region.photoObjectId ? { maskPoints: region.points } : {}) }
            : region));
        }
      }
      await base44.entities.VisualSession.update(sessionId, {
        mask_file_uri: up.file_uri,
        regions_count: regions.length,
        active_source_image_id: activeImage.id,
        active_source_image_uri: activeImage.file_uri || "",
        intervention_type: interventionForOperation(operation),
        instructions,
        status: session?.status === "captura" ? "edicion" : session?.status,
      });
      setSavedAt(new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" }));
      queryClient.invalidateQueries({ queryKey: ["visual-session", sessionId] });
      return { maskUri: up.file_uri, image: activeImage };
    } finally {
      regionSaveRef.current = false;
      setSavingRegions(false);
    }
  };

  const handleSave = async () => {
    try {
      await saveRegions();
      toast({ title: "Zona guardada", description: `${regions.length} marca(s) y su máscara quedaron guardadas.` });
    } catch (e) {
      setError(e?.message || "No se pudo guardar la zona.");
      toast({ title: "No se guardaron las zonas", description: e?.message, variant: "destructive" });
    }
  };

  const handleBidai = async () => {
    setBidaiLoading(true);
    setError("");
    try {
      const res = await base44.functions.invoke("visualStudioBidai", {
        instructions,
        intervention_type: interventionForOperation(operation),
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);
      applyOperation(OPERATION_BY_REGION[data.intervention_type] || operation);
      if (data.materials?.length) {
        setMaterials(data.materials.map((m) => ({ name: m.name, color_hex: m.color_hex || "#9CA3AF", finish: m.finish || "" })));
      }
      if (data.preserve?.length) setPreserve(data.preserve.join(", "));
      setMeasurements({
        width_m: data.measurements?.width_m || 0,
        height_m: data.measurements?.height_m || 0,
        depth_m: data.measurements?.depth_m || 0,
      });
      setHints(data.missing_info || []);
      if (data.work_description && data.work_description !== instructions) {
        setInstructions((prev) => (prev.trim() ? prev : data.work_description));
      }
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "BIDAI no pudo interpretar la instrucción.");
    } finally {
      setBidaiLoading(false);
    }
  };

  // Motor externo: el trabajo se completa en el servidor de inferencia.
  const waitForJob = async (jobId) => {
    for (let i = 0; i < 36; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      const res = await base44.functions.invoke("visualStudioTrabajoEstado", { job_id: jobId });
      const data = res?.data ?? res;
      if (data?.status === "completado") return data;
      if (data?.status === "error") return { status: "error", error: data.error };
      if (data?.status === "cancelado") return { status: "cancelado", error: "El trabajo se canceló." };
    }
    return { status: "procesando", error: "El trabajo sigue en proceso. Revisa las variantes en unos minutos." };
  };

  const handleGenerate = async () => {
    if (!activeImage) {
      setError("Sube una fotografía antes de generar.");
      return;
    }
    if (!regions.length) {
      setError("Marca al menos una zona sobre la fotografía.");
      return;
    }
    if (!instructions.trim()) {
      setError("Escribe qué quieres cambiar.");
      return;
    }
    setGenerating(true);
    setError("");
    try {
      await saveRegions();

      const summary = regionSummary(regions);
      const variantLabel = `Propuesta ${String.fromCharCode(65 + variants.length)}`;

      // Máscara binaria de la operación activa, a la medida exacta de la foto.
      const maskWidth = activeImage.width || 1200;
      const maskHeight = activeImage.height || 900;
      const operationMask = renderMaskDataUrl(regions, maskWidth, maskHeight, { operation });

      // Salvaguarda: una máscara vacía no tiene nada que reconstruir. Se detiene
      // antes de subir el archivo y antes de consumir créditos del proveedor.
      const maskCoverage = await measureMaskCoverage(operationMask);
      if (operation === "remove" && maskCoverage <= 0) {
        throw new Error(
          "La marca no generó máscara: dibuja la zona a intervenir con Pincel, Rectángulo o Polígono antes de generar.",
        );
      }

      const maskFile = dataUrlToFile(operationMask, `mascara-${operation}-${sessionId}.png`);
      const maskUp = await base44.integrations.Core.UploadPrivateFile({ file: maskFile });

      const res = await base44.functions.invoke("visualStudioGenerar", {
        session_id: sessionId,
        visual_project_id: session?.visual_project_id || "",
        client_email: session?.client_email || "",
        source_image_id: activeImage.id,
        source_image_uri: activeImage.file_uri || "",
        source_image_url: activeImage.file_url || "",
        mask_uri: maskUp.file_uri,
        mask_url: "",
        mask_operation: operation,
        mask_width: maskWidth,
        mask_height: maskHeight,
        operation,
        intervention_type: interventionForOperation(operation),
        instructions,
        materials,
        preserve: preserve.split(",").map((s) => s.trim()).filter(Boolean),
        measurements,
        variant_label: variantLabel,
        zone: session?.zone_name || "",
      });
      const data = res?.data ?? res;
      if (data?.error) {
        throw new Error(data.detail ? `${data.error}: ${data.detail}` : data.error);
      }

      // Motor externo: se consulta el trabajo hasta que termina.
      if (data?.status === "procesando" && data.job_id) {
        const finished = await waitForJob(data.job_id);
        if (finished.status !== "completado") {
          throw new Error(finished.error || "El motor no completó la visualización.");
        }
      }

      await base44.entities.VisualSession.update(sessionId, {
        status: "generada",
        last_generated_at: new Date().toISOString(),
        regions_count: summary.total,
      });
      queryClient.invalidateQueries({ queryKey: ["visual-variants", sessionId] });
      queryClient.invalidateQueries({ queryKey: ["visual-session", sessionId] });
      toast({
        title: "Visualización generada",
        description: data?.warning || `${variantLabel} lista para comparar y aprobar.`,
      });
    } catch (e) {
      setError(e?.response?.data?.detail || e?.response?.data?.error || e?.message || "No se pudo generar la visualización.");
    } finally {
      setGenerating(false);
    }
  };

  const confirmApprove = async () => {
    const v = approveTarget;
    if (!v) return;
    setBusyId(v.id);
    try {
      const user = await base44.auth.me().catch(() => null);
      await base44.entities.VisualVariant.update(v.id, {
        status: "aprobada",
        approved_at: new Date().toISOString(),
        approved_by_name: user?.full_name || user?.email || "",
      });
      await base44.entities.VisualApproval.create({
        visual_variant_id: v.id,
        visual_project_id: v.visual_project_id || "",
        client_email: v.client_email || "",
        decision: "aprobada",
        approved_by_name: user?.full_name || user?.email || "",
        approved_by_email: user?.email || "",
        approved_by_role: user?.role || "user",
        decided_at: new Date().toISOString(),
      });
      if (project) {
        await base44.entities.VisualProject.update(project.id, {
          status: "aprobado",
          approved_variant_uri: v.image_uri || "",
          cover_image_uri: project.cover_image_uri || v.source_image_uri || "",
        });
        queryClient.invalidateQueries({ queryKey: ["visual-project", project.id] });
      }
      await base44.entities.VisualSession.update(sessionId, { status: "aprobada" });
      queryClient.invalidateQueries({ queryKey: ["visual-variants", sessionId] });
      queryClient.invalidateQueries({ queryKey: ["visual-session", sessionId] });
      setApproveTarget(null);
      toast({ title: "Propuesta aprobada", description: `${v.variant_label} queda como referencia de la obra.` });
    } catch (e) {
      setError(e?.message || "No se pudo aprobar la propuesta.");
    } finally {
      setBusyId("");
    }
  };

  const duplicateVariant = async (v) => {
    setBusyId(v.id);
    try {
      await base44.entities.VisualVariant.create({
        visual_session_id: v.visual_session_id,
        visual_project_id: v.visual_project_id || "",
        client_email: v.client_email || "",
        variant_label: `${v.variant_label} (copia)`,
        image_url: v.image_url || "",
        image_uri: v.image_uri || "",
        source_image_url: v.source_image_url || "",
        source_image_uri: v.source_image_uri || "",
        source_image_id: v.source_image_id || "",
        mask_url: v.mask_url || "",
        mask_uri: v.mask_uri || "",
        intervention_type: v.intervention_type,
        instructions: v.instructions || "",
        materials: v.materials || [],
        preserve_items: v.preserve_items || [],
        measurements: v.measurements || {},
        status: "pendiente",
        model: v.model || "automatic",
        prompt: v.prompt || "",
        generation_round: (v.generation_round || 1) + 1,
      });
      queryClient.invalidateQueries({ queryKey: ["visual-variants", sessionId] });
      toast({ title: "Variante duplicada", description: "Ajusta la instrucción y vuelve a generar." });
    } catch (e) {
      setError(e?.message || "No se pudo duplicar la variante.");
    } finally {
      setBusyId("");
    }
  };

  const deleteVariant = async (v) => {
    setBusyId(v.id);
    try {
      await base44.entities.VisualVariant.delete(v.id);
      queryClient.invalidateQueries({ queryKey: ["visual-variants", sessionId] });
    } catch (e) {
      setError(e?.message || "No se pudo eliminar la variante.");
    } finally {
      setBusyId("");
    }
  };

  const requestQuote = async (v) => {
    setBusyId(v.id);
    try {
      const res = await base44.functions.invoke("visualStudioCotizacion", { variant_id: v.id });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);
      setQuoteResult(data);
      queryClient.invalidateQueries({ queryKey: ["visual-variants", sessionId] });
      toast({ title: "Solicitud de cotización creada", description: `Folio ${data.folio}` });
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "No se pudo crear la cotización.");
    } finally {
      setBusyId("");
    }
  };

  const uploadPhotos = async (files, stage) => {
    setUploadingPhotos(true);
    try {
      const user = await base44.auth.me().catch(() => null);
      for (const file of files) {
        // Fotografía de seguimiento en almacenamiento privado.
        const up = await base44.integrations.Core.UploadPrivateFile({ file });
        await base44.entities.ProgressPhoto.create({
          visual_project_id: project?.id || "",
          variant_id: approvedVariant?.id || "",
          client_email: session?.client_email || "",
          file_uri: up.file_uri,
          stage,
          taken_by_name: user?.full_name || user?.email || "",
          taken_at: new Date().toISOString(),
        });
      }
      queryClient.invalidateQueries({ queryKey: ["visual-progress", project?.id] });
      toast({ title: stage === "final" ? "Fotografía final registrada" : "Avance registrado" });
    } catch (e) {
      setError(e?.message || "No se pudo subir la fotografía.");
    } finally {
      setUploadingPhotos(false);
    }
  };

  if (!sessionId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F8]">
        <Link to="/visual-studio" className="text-sm font-bold text-[#013144]">Abrir BID Visual Studio AI</Link>
      </div>
    );
  }

  if (!session) {
    return <div className="min-h-screen flex items-center justify-center bg-[#F4F6F8]"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>;
  }

  return (
    <div className="min-h-[100dvh] bg-[#F4F6F8] pb-28 overflow-x-hidden">
      <div className="max-w-6xl mx-auto px-3 sm:px-4 pt-4">
        <div className="flex items-center gap-2 mb-3">
          <Link to="/visual-studio" className="flex items-center gap-1 text-xs font-semibold text-gray-500">
            <ChevronLeft className="w-4 h-4" /> Visual Studio
          </Link>
        </div>

        <div className="mb-3">
          <h1 className="text-lg sm:text-xl font-extrabold text-gray-900 leading-tight">{session.zone_name}</h1>
          <p className="text-xs text-gray-500">
            {project?.title || "Propuesta visual"}{project?.property_address ? ` · ${project.property_address}` : ""}
          </p>
        </div>

        <div className="space-y-4">
          <VisualWorkflowNav
            active={activeStep}
            onChange={setActiveStep}
            hasPhoto={!!activeImage}
            hasRegions={regions.length > 0}
            hasVariants={variants.length > 0}
            hasApproved={!!approvedVariant}
          />

          <section id="bid-panel-foto" role="tabpanel" aria-labelledby="bid-tab-foto"
            className={activeStep === "foto" ? "space-y-3" : "hidden"}>
            <SourceStrip
              images={images}
              activeId={activeImage?.id || ""}
              uploading={uploadingSource}
              onSelect={(img) => { setActiveImageId(img.id); setActiveStep("disenar"); }}
              onAdd={uploadFiles}
            />
            {activeImage ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-3 space-y-2">
                <img src={pickFile(fileMap, "source", activeImage.id, activeImage.file_url)}
                  alt="Fotografía elegida para la propuesta"
                  className="w-full max-h-[55vh] object-contain rounded-xl bg-slate-100"/>
                <button type="button" onClick={() => setActiveStep("disenar")}
                  className="w-full rounded-xl bg-[#013144] text-white text-sm font-bold py-3">
                  Diseñar sobre esta fotografía
                </button>
              </div>
            ) : (
              <p className="bg-white rounded-xl p-4 text-sm text-gray-600">Usa Cámara o Subir para empezar. Puedes agregar más ángulos después.</p>
            )}
          </section>

          <section id="bid-panel-disenar" role="tabpanel" aria-labelledby="bid-tab-disenar"
            className={activeStep === "disenar" ? "space-y-3" : "hidden"}>
            {activeImage ? (
              <>
                <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-3 items-start">
                  <div className="min-w-0 space-y-3 order-2 lg:order-1">
                    <CanvasEditor
                      key={photoId}
                      imageUrl={pickFile(fileMap, "source", activeImage.id, activeImage.file_url)}
                      regions={regions}
                      tool={tool}
                      regionType={regionType}
                      selectedIndex={selectedIndex}
                      onSelect={setSelectedIndex}
                      onChange={applyRegions}
                      onBeginDrag={beginDrag}
                      disabled={!regionsReady || savingRegions || savingObject}
                    />
                    {!regionsReady && (
                      <p role="status" className="text-sm text-gray-600">
                        {photoLoadError || "Cargando zonas y elementos…"}
                        {photoLoadError && <button type="button" onClick={() => setLoadAttempt((count) => count + 1)}
                          className="ml-2 font-bold underline">Reintentar</button>}
                      </p>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-gray-500">{regions.length} marca(s){savedAt ? ` · guardado ${savedAt}` : ""}</p>
                      <button type="button" onClick={handleSave} disabled={!regionsReady || savingRegions || savingObject}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-gray-200 text-xs font-bold text-[#013144] disabled:opacity-50">
                        {savingRegions ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        Guardar zonas
                      </button>
                    </div>
                    <EditorToolbar
                      allowObjects={canEditObjects}
                      tool={tool}
                      setTool={setTool}
                      regionType={regionType}
                      setRegionType={applyRegionType}
                      operation={operation}
                      operationLabel={OPERATION_LABELS[operation]}
                      canUndo={undoStack.length > 0}
                      canRedo={redoStack.length > 0}
                      onUndo={undo}
                      onRedo={redo}
                      selectedIndex={regions[selectedIndex]?.elementId ? -1 : selectedIndex}
                      onDeleteSelected={deleteSelected}
                    />
                  </div>
                  <div className="min-w-0 space-y-3 order-1 lg:order-2">
                    {canEditObjects && <ObjectPlacementToolbar
                      key={photoId}
                      regions={regions}
                      selectedIndex={selectedIndex}
                      onSelect={selectObject}
                      onAdd={addObject}
                      onTransform={transformSelectedObject}
                      onConfigure={() => configureSelectedObject()}
                      disabled={!regionsReady || savingRegions || savingObject}
                    />}
                    <div className="bg-white border border-gray-200 rounded-xl p-3 space-y-2 text-xs text-gray-600">
                      <p className="font-bold text-[#013144]">Más formas de editar</p>
                      <p>Usa Pincel, Rectángulo o Polígono debajo de la foto para marcar zonas.</p>
                      <button type="button" onClick={() => setActiveStep("foto")}
                        className="font-semibold underline text-[#013144]">Cambiar fotografía</button>
                    </div>
                  </div>
                </div>
                {canEditObjects && <AdvancedSection key={photoId} allowed title="Elementos y propiedades de la escena" openRequest={photoObjectRequest?.key}>
                  <SceneElementsPanel
                    sessionId={sessionId}
                    activeImage={activeImage}
                    regions={regions}
                    selectedIndex={selectedIndex}
                    photoObject={photoObject ? { ...photoObjectRequest, region: photoObject } : null}
                    onEditPhotoObject={configureSelectedObject}
                    onCancelPhotoObject={() => setPhotoObjectRequest(null)}
                    onPhotoObjectSaved={onPhotoObjectSaved}
                    onElementArchived={onSceneElementArchived}
                    onSavingObject={setSavingObject}
                  />
                </AdvancedSection>}
                <button type="button" onClick={() => setActiveStep("visualizar")}
                  className="w-full rounded-xl bg-[#013144] py-3 text-white font-bold text-sm">
                  Continuar para visualizar propuesta
                </button>
              </>
            ) : (
              <div className="bg-white border rounded-xl p-4 space-y-2">
                <p className="text-sm text-gray-600">Necesitas una fotografía antes de colocar objetos o dibujar.</p>
                <button type="button" onClick={() => setActiveStep("foto")} className="text-sm font-bold text-[#013144] underline">Ir a fotografías</button>
              </div>
            )}
          </section>

          <section id="bid-panel-visualizar" role="tabpanel" aria-labelledby="bid-tab-visualizar"
            className={activeStep === "visualizar" ? "space-y-3" : "hidden"}>
            {!activeImage && <p className="text-sm text-amber-700 bg-amber-50 p-3 rounded-xl">Primero toma o sube una fotografía en el paso Foto.</p>}
            {!regions.length && <p className="text-xs text-amber-700 bg-amber-50 p-3 rounded-xl">Primero marca una zona en el paso Diseñar.</p>}
            <div className="grid lg:grid-cols-2 items-start gap-3">
              <InterventionPanel
                operation={operation}
                setOperation={applyOperation}
                instructions={instructions}
                setInstructions={setInstructions}
                materials={materials}
                setMaterials={setMaterials}
                measurements={measurements}
                setMeasurements={setMeasurements}
                preserve={preserve}
                setPreserve={setPreserve}
                onBidai={handleBidai}
                bidaiLoading={bidaiLoading}
                bidaiHints={hints}
                onGenerate={handleGenerate}
                generating={generating}
                canGenerate={!!activeImage && regions.length > 0 && instructions.trim().length > 0}
                error={error}
                hasRegions={regions.length > 0}
              />
              <div className="min-w-0 space-y-3">
                {quoteResult && (
                  <div className="rounded-2xl bg-green-50 border border-green-200 p-3">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-green-800">
                      <CheckCircle2 className="w-4 h-4" /> Cotización {quoteResult.folio} creada
                    </p>
                    <a href={quoteResult.url} target="_blank" rel="noreferrer"
                      className="text-xs font-bold text-green-700 underline">Ver cotización <ExternalLink className="w-3 h-3 inline" /></a>
                  </div>
                )}
                <p className="text-xs font-bold uppercase text-gray-500">Propuestas visuales ({variants.length})</p>
                <VariantsPanel
                  variants={variants}
                  busyId={busyId}
                  onApprove={setApproveTarget}
                  onDuplicate={duplicateVariant}
                  onDelete={deleteVariant}
                  onQuote={requestQuote}
                  onCompare={(v, imageUrl, sourceUrl) => setCompare({
                    beforeUrl: sourceUrl || v.source_image_url,
                    afterUrl: imageUrl || v.image_url,
                    beforeLabel: "Original",
                    afterLabel: v.variant_label,
                  })}
                />
              </div>
            </div>
          </section>

          <section id="bid-panel-etapas" role="tabpanel" aria-labelledby="bid-tab-etapas"
            className={activeStep === "etapas" ? "space-y-3" : "hidden"}>
            <ConstructionFlowPanel
              sessionId={sessionId}
              session={session}
              activeImage={activeImage}
              regions={regions}
              finalVariant={finalVariant}
              instructions={instructions}
              materials={materials}
              preserve={preserve}
              measurements={measurements}
              sourceUrl={pickFile(fileMap, "source", activeImage?.id, activeImage?.file_url)}
              finalUrl={pickFile(fileMap, "variant", finalVariant?.id, finalVariant?.image_url)}
              onCompare={setCompare}
              onSaveRegions={saveRegions}
            />
          </section>

          <section id="bid-panel-resultado" role="tabpanel" aria-labelledby="bid-tab-resultado"
            className={activeStep === "resultado" ? "space-y-3" : "hidden"}>
            {!approvedVariant && (
              <div className="bg-white border border-gray-200 rounded-xl p-3 space-y-2">
                <p className="text-xs text-gray-600">Aprueba una propuesta en Visualizar antes de documentar la ejecución. Puedes subir fotos de avance cuando corresponda.</p>
                <button type="button" onClick={() => setActiveStep("visualizar")}
                  className="text-xs font-bold text-[#013144] underline">Ir a propuestas para aprobar o cotizar</button>
              </div>
            )}
            <ProgressPanel
              project={project}
              session={session}
              approvedVariant={approvedVariant}
              photos={photos}
              uploading={uploadingPhotos}
              onUpload={uploadPhotos}
              onCompare={setCompare}
            />
          </section>

          {(activeStep === "visualizar" || activeStep === "etapas" || activeStep === "resultado") && (
            <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"/>
              <p className="text-xs text-amber-800">Visualización conceptual, no plano técnico. Las dimensiones, los sistemas y las condiciones de obra requieren verificación profesional.</p>
            </div>
          )}
        </div>
      </div>

      <Dialog open={!!compare} onOpenChange={(o) => !o && setCompare(null)}>
        <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Comparador</DialogTitle></DialogHeader>
          {compare && (
            <BeforeAfter
              beforeUrl={compare.beforeUrl}
              afterUrl={compare.afterUrl}
              beforeLabel={compare.beforeLabel}
              afterLabel={compare.afterLabel}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!approveTarget} onOpenChange={(o) => !o && setApproveTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Aprobar propuesta</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {approveTarget && (
              <img
                src={pickFile(fileMap, "variant", approveTarget.id, approveTarget.image_url)}
                alt={approveTarget.variant_label}
                className="w-full rounded-xl"
              />
            )}
            <p className="text-sm text-gray-700">
              Confirmas <strong>{approveTarget?.variant_label}</strong> como propuesta aprobada. Quedará vinculada al proyecto para compararla con la obra terminada.
            </p>
            <p className="text-[11px] text-gray-500">
              Visualización conceptual sujeta a validación técnica, materiales, medidas y condiciones de obra.
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setApproveTarget(null)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600">
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmApprove}
                disabled={busyId === approveTarget?.id}
                className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-60"
                style={{ backgroundColor: "#2E9E5B" }}
              >
                Aprobar diseño
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { ChevronLeft, Loader2, AlertTriangle, CheckCircle2, ExternalLink } from "lucide-react";
import CanvasEditor from "@/components/visualstudio/CanvasEditor";
import ObjectPlacementToolbar from "@/components/visualstudio/ObjectPlacementToolbar";
import {makeObjectRegion,isObjectRegion,objectTypologyFromRegion} from "@/lib/visualObjectPlacement";
import EditorToolbar from "@/components/visualstudio/EditorToolbar";
import SourceStrip from "@/components/visualstudio/SourceStrip";
import InterventionPanel from "@/components/visualstudio/InterventionPanel";
import VariantsPanel from "@/components/visualstudio/VariantsPanel";
import FullImagePreview from "@/components/visualstudio/FullImagePreview";
import ConstructionFlowPanel from "@/components/visualstudio/flow/ConstructionFlowPanel";
import VisualWorkflowNav from "@/components/visualstudio/VisualWorkflowNav";
import SceneElementsPanel from "@/components/visualstudio/scene/SceneElementsPanel";
import BeforeAfter from "@/components/visualstudio/BeforeAfter";
import ProgressPanel from "@/components/visualstudio/ProgressPanel";
import {
  renderMaskDataUrl, dataUrlToFile, regionSummary, normalizeShape,
  OPERATION_LABELS, OPERATION_BY_REGION, REGION_BY_OPERATION,
  operationForRegion, interventionForOperation,
} from "@/lib/visualStudio";
import { useVisualFiles, pickFile } from "@/lib/visualStudioFiles";
import { usePhotoInterventionElements } from "@/lib/usePhotoInterventionElements";
import { approvedProposalForPhoto, proposalMatchesPhoto, saveProposalApproval } from "@/lib/visualApproval";
import { designFields, loadPhotoDesign, proposalTargetRegions, savePhotoDesign, scrollOnPhaseChange } from "@/lib/visualDesign";
import ProposalScopeReview from "@/components/visualstudio/ProposalScopeReview";
import ApprovedVisualResult from "@/components/visualstudio/ApprovedVisualResult";
import {
  defaultVisualDescription, getInterventionElement, mergeSuggestedMeasures, requestedFurnitureTypology,
  summarizeIntervention, visualMeasures, visualObjectTextDetails,
} from "../../base44/shared/visualIntervention.js";
import { resolveBarraStorage } from "../../base44/shared/visualBarra.js";

const STORAGE_LABEL = { abierto: "Abierto", puertas: "Con puertas", cajones: "Con cajones" };
const DESIGN_FURNITURE = { barra: "Barra", mueble_tablaroca: "Mueble de tablaroca" };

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
  const lastPhase = useRef(activeStep);
  useLayoutEffect(() => {
    lastPhase.current = scrollOnPhaseChange(window, lastPhase.current, activeStep);
  }, [activeStep]);
  const [tool, setTool] = useState("seleccionar");
  const [regionType, setRegionType] = useState("remodelacion");
  const [photoRegions, setRegions] = useState([]);
  const [loadedPhoto, setLoadedPhoto] = useState("");
  const loadedRegionIds = useRef([]);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [elementOpenRequest,setElementOpenRequest]=useState(0);
  const [elementEditId, setElementEditId] = useState("");
  const [configuringObject,setConfiguringObject]=useState(false);
  const [visualUser, setVisualUser] = useState(null);
  useEffect(()=>{
    let active=true;
    base44.auth.me().then(user=>{if(active)setVisualUser(user)}).catch(()=>{});
    return ()=>{active=false};
  },[]);
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [activeImageId, setActiveImageId] = useState("");
  const [uploadingSource, setUploadingSource] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [savingRegions, setSavingRegions] = useState(false);
  const savingDesign = useRef(null);
  const [savedAt, setSavedAt] = useState("");

  const [workDrafts, setWorkDrafts] = useState({});
  const [bidaiLoading, setBidaiLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const generationRequest = useRef(false);
  const [proposalConfirm, setProposalConfirm] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [error, setError] = useState("");

  const [busyId, setBusyId] = useState("");
  const [compare, setCompare] = useState(null);
  const [approveTarget, setApproveTarget] = useState(null);
  const [approvalError, setApprovalError] = useState("");
  const approvalRequest = useRef(false);
  const [imagePreview, setImagePreview] = useState(null);
  const [processProposalId, setProcessProposalId] = useState("");
  const [quoteResult, setQuoteResult] = useState(null);

  // Sincronización herramienta ↔ modo de intervención: una sola fuente de verdad,
  // para que la marca "Demoler" nunca envíe un prompt de acabados.
  const applyRegionType = (type) => {
    setRegionType(type);
    const mapped = operationForRegion(type);
    if (mapped && !workRegion) setOperation(mapped);
  };

  const applyOperation = (op) => {
    setOperation(op);
    const mapped = REGION_BY_OPERATION[op];
    if (mapped) setRegionType(mapped);
    if (mapped && workRegion?.type && workRegion.type !== "conservar") {
      applyRegions(regions.map((region) => region === workRegion ? { ...region, type: mapped } : region));
      if (selectedIndex >= 0) setSelectedIndex(selectedIndex);
    }
  };

  const liveWork = useRef("");
  const livePhoto = useRef("");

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
  const canEditObjects = visualUser?.role === "admin" || visualUser?.role === "arquitecto"
    || (!!visualUser?.id && (project?.created_by_id === visualUser.id || session?.created_by_id === visualUser.id));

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

  const activeImage = images.find((i) => i.id === (activeImageId || session?.active_source_image_id)) || images[0];
  const photoId = activeImage?.id || "";
  livePhoto.current = photoId;
  const regions = loadedPhoto === photoId ? photoRegions : [];
  const { elements: photoElements } = usePhotoInterventionElements(sessionId, photoId);
  const editableRegions = regions.filter((region) => region.type !== "conservar");
  const singleBar = editableRegions.length === 1 && objectTypologyFromRegion(editableRegions[0]) === "barra" ? editableRegions[0] : null;
  const workRegionIndex = selectedIndex < 0 && singleBar ? regions.indexOf(singleBar) : selectedIndex;
  const registeredElement = loadedPhoto === photoId ? getInterventionElement(photoElements, regions, workRegionIndex) : null;
  const configured = registeredElement ? summarizeIntervention(registeredElement) : null;
  const registeredOperation = OPERATION_BY_REGION[configured?.operation];
  const selectedRegion = regions[selectedIndex];
  const workRegion = selectedRegion || singleBar || (regions.length === 1 ? regions[0] : null);
  const workPrefix = `${sessionId}/${photoId}/`;
  const workKey = workPrefix + (workRegion?.localKey || workRegion?.id || "general");
  liveWork.current = workKey;
  const work = { ...(workRegion ? workRegion.visualWork : activeImage?.visual_work), ...workDrafts[workKey] };
  const operation = OPERATION_BY_REGION[workRegion?.type] || work.operation || registeredOperation
    || (photoId === session?.active_source_image_id ? OPERATION_BY_REGION[session.intervention_type] : "") || "finish";
  const instructions = work.instructions ?? (defaultVisualDescription(configured) || (
    selectedIndex < 0 && photoId === session?.active_source_image_id ? (session.instructions || "") : ""
  ));
  const hasConfigured = !!configured;
  const measurements = hasConfigured ? visualMeasures(configured.measurements, configured.typology) : (work.measurements || {});
  const materials = hasConfigured
    ? (configured.material ? [{ name: configured.material, ...(configured.finish ? { finish: configured.finish } : {}) }]
      : configured.finish ? [{ name: configured.finish }] : [])
    : (work.materials || []);
  const preserve = work.preserve || "";
  const setWorkField = (key, value) => setWorkDrafts((current) => {
    const previous = { ...work, ...current[workKey] };
    return { ...current, [workKey]: { ...previous, [key]: typeof value === "function" ? value(previous[key]) : value } };
  });
  const setMaterials = (value) => setWorkField("materials", (previous) => typeof value === "function" ? value(previous || []) : value);
  const setMeasurements = (value) => setWorkField("measurements", (previous) => typeof value === "function" ? value(previous || {}) : value);
  const setPreserve = (value) => setWorkField("preserve", value);
  const setInstructions = (value) => setWorkField("instructions", value);
  const setOperation = (value) => setWorkField("operation", value);
  const approvedVariant = variants.find((v) => v.status === "aprobada");
  const singlePhoto = images.length === 1;
  const selectedProposal = variants.find((variant) => variant.id === processProposalId
    && variant.status === "aprobada" && !variant.is_deleted && proposalMatchesPhoto(variant, activeImage, singlePhoto));
  const finalVariant = selectedProposal || approvedProposalForPhoto(variants, activeImage, singlePhoto);
  const scopedVariants = variants.filter((variant) => proposalMatchesPhoto(variant, activeImage, singlePhoto));
  const proposalTargets = proposalTargetRegions(regions, REGION_BY_OPERATION[operation],
    selectedRegion && selectedRegion.type !== "conservar" ? selectedRegion.localKey || selectedRegion.id : "");
  const activeTargets = proposalTargets.filter((region) => region.type !== "conservar");
  const proposalElementId = activeTargets.length === 1 ? configured?.elementId || activeTargets[0].elementId || undefined : undefined;
  const actionRegions = regions.filter((region) => region.type === REGION_BY_OPERATION[operation]);
  const containsFurniture = actionRegions.some((region) => (
    Object.hasOwn(DESIGN_FURNITURE, objectTypologyFromRegion(region))
    || photoElements.some((element) => element.id === region.elementId && Object.hasOwn(DESIGN_FURNITURE, element.typology_key))
  ));
  const requestedTypology = operation === "construct" ? requestedFurnitureTypology(instructions) : "";
  const needsSingleFigure = activeTargets.length > 1 && (containsFurniture || !!requestedTypology);
  const mark = activeTargets.length === 1 ? activeTargets[0] : null;
  const markedTypology = mark ? configured?.typology || objectTypologyFromRegion(mark) : "";
  const typologyConflict = !!(markedTypology && requestedTypology && markedTypology !== requestedTypology);
  const proposalTypology = markedTypology || (mark && !mark.elementId ? requestedTypology : "");
  const textDetails = visualObjectTextDetails(proposalTypology, instructions);
  const proposalMeasurements = mergeSuggestedMeasures(measurements, textDetails.measurements);
  const proposalMaterials = textDetails.material && !configured?.material && (configured || !materials.length)
    ? [{ name: textDetails.material, finish: configured?.finish }]
    : materials;
  const selectedStorage = proposalTypology === "barra" ? resolveBarraStorage(configured?.storage, instructions) : "";
  const scopeDetails = DESIGN_FURNITURE[proposalTypology] ? {
    label: DESIGN_FURNITURE[proposalTypology], measurements: proposalMeasurements,
    storageLabel: STORAGE_LABEL[selectedStorage], reachesCeiling: textDetails.reachesCeiling,
  } : null;
  const storageForRegion = (region) => {
    if (objectTypologyFromRegion(region) !== "barra") return undefined;
    const key = region.localKey || region.id;
    const index = regions.findIndex((item) => (item.localKey || item.id) === key);
    const element = index >= 0 ? getInterventionElement(photoElements, regions, index) : null;
    const description = workDrafts[workPrefix + key]?.instructions ?? region.visualWork?.instructions;
    return resolveBarraStorage(element?.technical_meta?.almacenamiento, description || "");
  };
  const needsRailingReview = /barandal|protecci[oó]n contra ca[ií]das/i.test([instructions, ...scopedVariants.map((variant) => variant.instructions)].join(" "));
  const { data: trackingAccess } = useQuery({
    queryKey: ["visual-progress-access", sessionId, approvedVariant?.id],
    enabled: activeStep === "resultado" && !!approvedVariant?.id,
    queryFn: async () => {
      const res = await base44.functions.invoke("visualSceneEngine", {
        action: "progress_access", session_id: sessionId, variant_id: approvedVariant.id,
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);
      return data;
    },
  });
  const canTrackWork = trackingAccess?.available === true;
  const { data: photos = [] } = useQuery({
    queryKey: ["visual-progress", project?.id],
    queryFn: () => base44.entities.ProgressPhoto.filter({ visual_project_id: project.id, is_deleted: { $ne: true } }, "-created_date"),
    enabled: !!project?.id && canTrackWork,
  });

  // Fotografías y renders son privados: se resuelven con URL firmada temporal.
  const { map: fileMap } = useVisualFiles([
    ...(activeImage?.id ? [{ kind: "source", id: activeImage.id }] : []),
    ...(approveTarget?.id ? [{ kind: "variant", id: approveTarget.id }] : []),
    ...(finalVariant?.id ? [{ kind: "variant", id: finalVariant.id }] : []),
  ]);

  useEffect(() => {
    if (!session) return;
    if (!activeImageId) {
      setActiveImageId(session.active_source_image_id || "");
    }
  }, [session]);

  useEffect(() => {
    if (!photoId) return;
    let current = true;
    setLoadedPhoto("");
    setSavedAt("");
    loadedRegionIds.current = [];
    setSelectedIndex(-1);
    setElementOpenRequest(0);
    setElementEditId("");
    setUndoStack([]);
    setRedoStack([]);
    loadPhotoDesign(base44.entities.EditRegion, { visual_session_id: sessionId, source_image_id: photoId }, savingDesign.current)
      .then((rows) => {
        if (!current) return;
        loadedRegionIds.current = rows.map(({ id }) => id);
        setRegions(rows.map((r) => ({
          id: r.id, localKey: r.editor_key || r.id, elementId: r.element_id || "",
          visualWork: r.visual_work, type: r.type, shape: r.shape, points: r.points || [], label: r.label || "",
        })));
        setLoadedPhoto(photoId);
      })
      .catch(() => { if (current) setError("No se pudieron cargar las zonas de esta fotografía."); });
    return () => { current = false; };
  }, [photoId, sessionId]);

  const selectMatchingRegion = (next) => {
    const previous = regions[selectedIndex];
    const key = previous?.localKey || previous?.id;
    setSelectedIndex(key ? next.findIndex((region) => (region.localKey || region.id) === key) : -1);
  };

  const applyRegions = (next) => {
    if (!photoId || loadedPhoto !== photoId) return;
    setUndoStack((s) => [...s, regions]);
    setRedoStack([]);
    selectMatchingRegion(next);
    setRegions(next.map((region) => region.id || region.localKey ? region : { ...region, localKey: crypto.randomUUID() }));
  };

  const addObject = (key) => {
    if (!activeImage || loadedPhoto !== photoId || !canEditObjects) return;
    applyRegions([...regions,makeObjectRegion(key, regions)]);
    setSelectedIndex(regions.length);
    setTool("objeto");
    setRegionType("construccion");
  };

  const configureSelectedObject = async () => {
    if (!canEditObjects || !selectedRegion || selectedRegion.type === "conservar") return;
    setActiveStep("disenar");
    setConfiguringObject(true);
    try {
      await saveRegions();
      if (livePhoto.current !== photoId) return;
      setElementEditId(configured?.elementId || "");
      setElementOpenRequest(n=>n+1);
    } catch(e) {setError(e?.message||"No se pudo guardar la zona.");}
    finally {setConfiguringObject(false);}
  };

  const useAllZones = () => {
    const key = workPrefix + "general";
    const all = { ...activeImage?.visual_work, ...workDrafts[key] };
    setWorkDrafts((current) => ({ ...current, [key]: {
      ...designFields({ instructions, materials, measurements, preserve }),
      ...(all.operation === operation ? all : {}),
      operation,
    } }));
    setSelectedIndex(-1);
  };

  const editRegisteredWork = () => {
    setActiveStep("disenar");
    if (!configured?.elementId) {
      configureSelectedObject();
      return;
    }
    if (!canEditObjects) return;
    setElementEditId(configured.elementId);
    setElementOpenRequest((request) => request + 1);
  };

  const linkSavedRegion = (elementId, original, imageId) => {
    if (!original || livePhoto.current !== imageId) return;
    setRegions((current) => current.map((region) => (
      region === original || (original.localKey && region.localKey === original.localKey)
        ? { ...region, elementId }
        : region
    )));
  };

  const undo = () => {
    if (!undoStack.length) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((s) => [...s, regions]);
    setUndoStack((s) => s.slice(0, -1));
    setRegions(prev);
    selectMatchingRegion(prev);
  };

  const redo = () => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((s) => [...s, regions]);
    setRedoStack((s) => s.slice(0, -1));
    setRegions(next);
    selectMatchingRegion(next);
  };

  const deleteSelected = () => {
    if (selectedIndex < 0) return;
    const selected = regions[selectedIndex];
    if (selected.id) setPendingDelete(selected.localKey || selected.id);
    else applyRegions(regions.filter((_, i) => i !== selectedIndex));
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
    if (loadedPhoto !== photoId) throw new Error("Espera a que se carguen las zonas de la fotografía.");
    if (savingDesign.current) throw new Error("El diseño se está guardando.");
    setSavingRegions(true);
    try {
      const maskWidth = activeImage.width || 1200;
      const maskHeight = activeImage.height || 900;
      const maskData = renderMaskDataUrl(regions, maskWidth, maskHeight);
      const maskFile = dataUrlToFile(maskData, `mascara-${sessionId}.png`);
      // La máscara también es privada: solo se comparte por URL firmada.
      const currentWork = designFields({ operation, instructions, materials, measurements, preserve });
      const scope = { visual_session_id: sessionId, source_image_id: activeImage.id };
      const regionsReady = savePhotoDesign({
        entity: base44.entities.EditRegion,
        scope,
        regions: regions.map((region) => ({ ...region, shape: normalizeShape(region.shape) })),
        workForRegion: (region) => {
          const key = workPrefix + (region.localKey || region.id);
          return key === workKey ? currentWork
            : workDrafts[key] ? { ...region.visualWork, ...workDrafts[key] } : region.visualWork;
        },
        clientEmail: session?.client_email || "",
        loadedIds: loadedRegionIds.current,
        uploadMask: () => base44.integrations.Core.UploadPrivateFile({ file: maskFile }),
      });
      savingDesign.current = { scope, regionsReady };
      const { maskUri, regions: persisted } = await regionsReady;
      if (livePhoto.current === photoId) loadedRegionIds.current = persisted.map(({ id }) => id);
      const editedLinks = persisted.filter((region) => {
        const current = photoElements.find((element) => element.id === region.elementId);
        return current && (normalizeShape(current.geometry?.shape) !== region.shape
          || JSON.stringify(current.geometry?.points) !== JSON.stringify(region.points));
      });
      if (editedLinks.length) {
        const result = await base44.functions.invoke("visualSceneEngine", {
          action: "sync_region_geometry", session_id: sessionId, source_image_id: photoId,
          region_ids: editedLinks.map(({ id }) => id),
        });
        const data = result?.data ?? result;
        if (data?.error) throw new Error(data.error);
        queryClient.invalidateQueries({ queryKey: ["scene-elements"] });
      }
      const photoDraft = workDrafts[workPrefix + "general"];
      const wholePhotoWork = workRegion
        ? (photoDraft && { ...activeImage.visual_work, ...photoDraft })
        : currentWork;
      if (wholePhotoWork) {
        await base44.entities.SourceImage.update(activeImage.id, { visual_work: designFields(wholePhotoWork) });
        queryClient.invalidateQueries({ queryKey: ["visual-sources", sessionId] });
      }
      await base44.entities.VisualSession.update(sessionId, {
        mask_file_uri: maskUri,
        regions_count: regions.length,
        active_source_image_id: activeImage.id,
        active_source_image_uri: activeImage.file_uri || "",
        intervention_type: interventionForOperation(operation),
        instructions,
        status: session?.status === "captura" ? "edicion" : session?.status,
      });
      if (livePhoto.current === photoId) {
        const byKey = new Map(persisted.map((region) => [region.localKey, region.id]));
        setRegions((current) => current.map((region) => {
          const id = byKey.get(region.localKey || region.id);
          return id && id !== region.id ? { ...region, id } : region;
        }));
        setSavedAt(new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" }));
      }
      queryClient.invalidateQueries({ queryKey: ["visual-session", sessionId] });
      return { maskUri, image: activeImage, regions: persisted };
    } finally {
      savingDesign.current = null;
      setSavingRegions(false);
    }
  };

  const handleSave = async () => {
    try {
      await saveRegions();
      toast({ title: "Diseño guardado" });
    } catch (e) {
      setError(e?.message || "No se pudo guardar la zona.");
    }
  };

  const handleBidai = async () => {
    if (!photoId || bidaiLoading) return;
    const requestWork = workKey;
    setBidaiLoading(true);
    setError("");
    try {
      const res = await base44.functions.invoke("visualStudioBidai", {
        session_id: sessionId,
        source_image_id: photoId,
        element_id: configured?.elementId || undefined,
        region_id: workRegion?.id || undefined,
        instructions,
        intervention_type: interventionForOperation(operation),
        has_region: activeTargets.length > 0,
        measurements,
        materials,
        preserve,
      });
      const data = res?.data ?? res;
      if (liveWork.current !== requestWork) return;
      if (data?.error) throw new Error(data.error);
      setWorkDrafts((current) => {
        const existing = current[requestWork] || {};
        return { ...current, [requestWork]: {
          ...existing,
          hints: data?.missing_info || [],
          summary: data?.work_description || "",
          suggestions: hasConfigured ? null : {
            measurements: mergeSuggestedMeasures({}, data?.measurements),
            materials: Array.isArray(data?.materials) ? data.materials.filter((item) => item?.name) : [],
            preserve: Array.isArray(data?.preserve) ? data.preserve.filter((item) => typeof item === "string").join(", ") : "",
          },
        } };
      });
    } catch (e) {
      if (liveWork.current === requestWork) setError(e?.response?.data?.error || e?.message || "BIDAI no pudo interpretar la instrucción.");
    } finally {
      setBidaiLoading(false);
    }
  };

  const applyBidaiSuggestions = () => {
    if (hasConfigured || !work.suggestions) return;
    setWorkDrafts((current) => {
      const previous = { ...work, ...current[workKey] };
      const suggestions = previous.suggestions;
      if (!suggestions) return current;
      return { ...current, [workKey]: {
        ...previous,
        measurements: mergeSuggestedMeasures(previous.measurements, suggestions.measurements),
        materials: previous.materials?.length ? previous.materials : suggestions.materials,
        preserve: previous.preserve?.trim() ? previous.preserve : suggestions.preserve,
        suggestions: null,
      } };
    });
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
    if (generationRequest.current || !proposalConfirm) return;
    if (!activeImage) {
      setError("Sube una fotografía antes de generar.");
      return;
    }
    if (!activeImage.width || !activeImage.height) {
      setError("La fotografía guardada no tiene resolución registrada. Sube de nuevo la foto para marcarla a escala.");
      return;
    }
    if (!proposalTargets.length) {
      setError("Marca al menos una zona sobre la fotografía.");
      return;
    }
    if (needsSingleFigure) {
      setError("Selecciona una sola figura de barra o mueble para conservar su alcance y sus medidas.");
      return;
    }
    if (typologyConflict) {
      setError("La figura y la descripción indican elementos distintos. Revisa el alcance en Diseñar.");
      return;
    }
    if (!instructions.trim()) {
      setError("Escribe qué quieres cambiar.");
      return;
    }
    generationRequest.current = true;
    setGenerating(true);
    setProposalConfirm(false);
    setError("");
    try {
      const saved = await saveRegions();
      if (livePhoto.current !== saved.image.id || liveWork.current !== workKey) {
        throw new Error("Cambió la fotografía o la zona. Revisa el alcance antes de confirmar la generación.");
      }

      const summary = regionSummary(regions);
      const variantLabel = `Propuesta ${String.fromCharCode(65 + variants.length)}`;

      const targetKeys = new Set(proposalTargets.map((region) => region.localKey || region.id));
      const targetRegions = saved.regions.filter((region) => targetKeys.has(region.localKey || region.id));

      const res = await base44.functions.invoke("visualStudioGenerar", {
        session_id: sessionId,
        visual_project_id: session?.visual_project_id || "",
        client_email: session?.client_email || "",
        source_image_id: activeImage.id,
        source_image_uri: activeImage.file_uri || "",
        source_image_url: activeImage.file_url || "",
        mask_operation: operation,
        mask_width: saved.image.width,
        mask_height: saved.image.height,
        target_regions: targetRegions.map(({ id, type, shape, points, label, elementId }) => ({ id, type, shape, points, label, elementId })),
        target_element_id: proposalElementId,
        operation,
        intervention_type: interventionForOperation(operation),
        instructions: [
          instructions,
          configured?.frame === "retirar" ? "El retiro de puerta y marco está previsto en la ficha." : "",
          configured?.frame === "retirado" ? "El hueco ya está libre de puerta y marco." : "",
          configured?.jointTreatment ? `Tratamiento de juntas: ${configured.jointTreatment}.` : "",
        ].filter(Boolean).join("\n"),
        materials: proposalMaterials,
        preserve: preserve.split(",").map((s) => s.trim()).filter(Boolean),
        measurements: proposalMeasurements,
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
      generationRequest.current = false;
      setGenerating(false);
    }
  };

  const openProposalProcess = (proposal) => {
    const source = images.find((photo) => proposalMatchesPhoto(proposal, photo, singlePhoto));
    if (source) setActiveImageId(source.id);
    setProcessProposalId(proposal.id);
    setActiveStep("etapas");
  };

  const rejectVariant = async (variant) => {
    if (variant.status !== "pendiente" || busyId) return;
    setBusyId(variant.id);
    setError("");
    try {
      await base44.entities.VisualVariant.update(variant.id, { status: "rechazada" });
      await queryClient.invalidateQueries({ queryKey: ["visual-variants", sessionId] });
    } catch {
      setError("No se pudo guardar el rechazo de la propuesta.");
    } finally {
      setBusyId("");
    }
  };

  const confirmApprove = async () => {
    const v = approveTarget;
    if (!v || approvalRequest.current) return;
    approvalRequest.current = true;
    setApprovalError("");
    setBusyId(v.id);
    try {
      const user = await base44.auth.me();
      const saved = await saveProposalApproval({
        entities: base44.entities, variant: v, sessionId, project, user,
      });
      queryClient.setQueryData(["visual-variants", sessionId], (previous = []) =>
        previous.map((variant) => variant.id === saved.id ? { ...variant, ...saved } : variant));
      if (project) queryClient.invalidateQueries({ queryKey: ["visual-project", project.id] });
      queryClient.invalidateQueries({ queryKey: ["visual-variants", sessionId] });
      queryClient.invalidateQueries({ queryKey: ["visual-session", sessionId] });
      setApproveTarget(null);
      openProposalProcess(saved);
      toast({ title: "Propuesta aprobada", description: `${v.variant_label} queda como referencia de la obra.` });
    } catch {
      setApprovalError("No se pudo completar la aprobación. Intenta nuevamente.");
    } finally {
      approvalRequest.current = false;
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
        ...(v.design_scope ? { design_scope: v.design_scope } : {}),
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
    if (!trackingAccess?.can_upload) return;
    setUploadingPhotos(true);
    try {
      for (const file of files) {
        // Fotografía de seguimiento en almacenamiento privado.
        const up = await base44.integrations.Core.UploadPrivateFile({ file });
        const response = await base44.functions.invoke("visualSceneEngine", {
          action: "progress_add", session_id: sessionId, variant_id: approvedVariant.id,
          file_uri: up.file_uri, stage,
        });
        const data = response?.data ?? response;
        if (data?.error) throw new Error(data.error);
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
    <div className="min-h-[100dvh] bg-[#F4F6F8] pb-8 overflow-x-clip">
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
                <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
                  <div className="min-w-0 space-y-3">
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
                      selectedIndex={selectedIndex}
                      selectedRegion={selectedRegion}
                      onDeleteSelected={deleteSelected}
                    />
                    <CanvasEditor
                      key={photoId}
                      imageUrl={pickFile(fileMap, "source", activeImage.id, activeImage.file_url)}
                      regions={regions}
                      tool={tool}
                      regionType={regionType}
                      selectedIndex={selectedIndex}
                      onSelect={setSelectedIndex}
                      onChange={applyRegions}
                      getRegionStorage={storageForRegion}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
                      <p className="text-slate-600">{regions.length} {regions.length === 1 ? "zona" : "zonas"}{savedAt ? ` · guardado ${savedAt}` : ""}</p>
                      {regions.length > 1 && selectedIndex >= 0 && (
                        <button type="button" onClick={useAllZones} className="min-h-11 font-semibold text-[#013144] underline">Trabajar con todas las zonas de esta acción</button>
                      )}
                      {canEditObjects && selectedRegion?.type === "construccion" && !isObjectRegion(selectedRegion) && (
                        <button type="button" onClick={configureSelectedObject} disabled={configuringObject}
                          className="min-h-11 font-semibold text-[#013144] underline">Propiedades de esta zona</button>
                      )}
                    </div>
                    {canEditObjects && <ObjectPlacementToolbar
                      selectedRegion={regions[selectedIndex]}
                      onAdd={addObject}
                      onConfigure={configureSelectedObject}
                      configuring={configuringObject}
                    />}
                  </div>
                  <InterventionPanel
                    operation={operation}
                    setOperation={applyOperation}
                    instructions={instructions}
                    setInstructions={setInstructions}
                    materials={materials}
                    setMaterials={setMaterials}
                    measurements={measurements}
                    setMeasurements={setMeasurements}
                    configured={configured}
                    modeIsRegistered={false}
                    onEditWork={editRegisteredWork}
                    typologyLabel={objectTypologyFromRegion(selectedRegion).replaceAll("_", " ")}
                    showPropertiesAction={!isObjectRegion(selectedRegion)}
                    storageLabel={selectedStorage ? STORAGE_LABEL[selectedStorage] : ""}
                    bidaiSummary={work.summary}
                    bidaiSuggestions={work.suggestions}
                    onApplySuggestions={applyBidaiSuggestions}
                    preserve={preserve}
                    setPreserve={setPreserve}
                    onBidai={handleBidai}
                    bidaiLoading={bidaiLoading}
                    bidaiHints={work.hints}
                    onSave={handleSave}
                    saving={savingRegions}
                    error={error}
                    hasRegions={regions.length > 0}
                  />
                </div>
                {canEditObjects &&
                  <SceneElementsPanel
                    key={photoId}
                    contextual
                    sessionId={sessionId}
                    activeImage={activeImage}
                    regions={regions}
                    selectedIndex={selectedIndex}
                    openRequest={elementOpenRequest}
                    editElementId={elementEditId}
                    onElementSaved={linkSavedRegion}
                  />
                }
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
            <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,.85fr)_minmax(0,1.15fr)]">
              <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4" aria-label="Alcance de la propuesta">
                <h3 className="font-semibold text-[#013144]">{configured?.label || OPERATION_LABELS[operation]}</h3>
                {instructions.trim() && <p className="text-sm text-slate-700">{instructions}</p>}
                {!!proposalMaterials.length && <p className="text-sm text-slate-600">
                  {proposalMaterials.map(({ name, finish }) => [name, finish].filter(Boolean).join(" · ")).join(", ")}
                </p>}
                {proposalTargets.length ? <ProposalScopeReview
                  url={pickFile(fileMap, "source", activeImage?.id, activeImage?.file_url)} regions={proposalTargets}
                  getRegionStorage={(region) => selectedStorage || storageForRegion(region)}
                  details={scopeDetails}
                /> : <p className="text-sm text-slate-600">Marca las zonas que quieres intervenir en Diseñar.</p>}
                {needsSingleFigure && <p className="text-sm text-slate-700">Selecciona una sola figura de barra o mueble para conservar su alcance y sus medidas.</p>}
                {typologyConflict && <p role="alert" className="text-sm text-red-700">La figura y la descripción indican elementos distintos. Revisa el alcance en Diseñar.</p>}
                {activeTargets.length === 1 && actionRegions.length > 1 && !containsFurniture && !requestedTypology && (
                  <button type="button" onClick={useAllZones} className="min-h-11 text-sm font-semibold text-[#013144] underline">
                    Incluir las {actionRegions.length} zonas marcadas para esta acción
                  </button>
                )}
                {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                <button type="button" onClick={() => setActiveStep(activeImage ? "disenar" : "foto")}
                  className="block min-h-11 text-sm font-semibold text-[#013144] underline">
                  Ajustar zona o instrucciones
                </button>
                <button type="button" onClick={() => { setError(""); setProposalConfirm(true); }}
                  disabled={!proposalTargets.length || needsSingleFigure || typologyConflict || !instructions.trim() || savingRegions || generating}
                  className="min-h-11 rounded-md bg-[#013144] px-4 text-sm font-semibold text-white disabled:opacity-50">
                  {generating ? "Generando propuesta…" : scopedVariants.length ? "Generar otra propuesta" : "Generar propuesta"}
                </button>
              </section>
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
                {!!scopedVariants.length && <p className="text-sm font-semibold text-slate-800">¿La propuesta coincide con el trabajo solicitado?</p>}
                {needsRailingReview && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                  Antes de cotizar o ejecutar cambios en un barandal, confirma con un profesional la protección contra caídas, el uso exterior, el viento, los anclajes y la normativa aplicable.
                </p>}
                <VariantsPanel
                  variants={scopedVariants}
                  busyId={busyId}
                  onApprove={(variant) => { setApprovalError(""); setApproveTarget(variant); }}
                  onOpenProcess={openProposalProcess}
                  onViewImage={setImagePreview}
                  onDuplicate={duplicateVariant}
                  onDelete={deleteVariant}
                  onReject={rejectVariant}
                  onQuote={requestQuote}
                  onCompare={(v, imageUrl, sourceUrl) => setCompare({
                    beforeUrl: sourceUrl || v.source_image_url,
                    afterUrl: imageUrl || v.image_url,
                    beforeLabel: "Original",
                    afterLabel: v.variant_label,
                    scopeRegions: v.design_scope?.target_regions,
                  })}
                />
              </div>
            </div>
          </section>

          <section id="bid-panel-etapas" role="tabpanel" aria-labelledby="bid-tab-etapas"
            className={activeStep === "etapas" ? "space-y-3" : "hidden"}>
            <ConstructionFlowPanel
              key={`${workKey}/${finalVariant?.id || ""}`}
              sessionId={sessionId}
              session={session}
              activeImage={activeImage}
              regions={regions}
              finalVariant={finalVariant}
              instructions={instructions}
              materials={materials}
              preserve={preserve}
              measurements={measurements}
              registeredSystem={configured}
              workScope={workKey}
              finalUrl={pickFile(fileMap, "variant", finalVariant?.id, finalVariant?.image_url)}
              onCompare={setCompare}
              onViewImage={setImagePreview}
              onSaveRegions={saveRegions}
              onOpenProposal={() => setActiveStep("visualizar")}
              onEditDesign={() => setActiveStep("disenar")}
            />
          </section>

          <section id="bid-panel-resultado" role="tabpanel" aria-labelledby="bid-tab-resultado"
            className={activeStep === "resultado" ? "space-y-3" : "hidden"}>
            {activeStep === "resultado" && finalVariant && <ApprovedVisualResult
              variant={finalVariant}
              sessionId={sessionId}
              sourceId={photoId}
              imageUrl={pickFile(fileMap, "variant", finalVariant.id, finalVariant.image_url)}
              onViewImage={setImagePreview}
              onCompare={setCompare}
            />}
            {!canTrackWork && (
              <div className="bg-white border border-gray-200 rounded-xl p-3 space-y-2">
                <p className="text-sm text-slate-700">{approvedVariant
                  ? "El seguimiento estará disponible cuando la orden o la obra vinculada esté confirmada."
                  : "Aprueba una propuesta en Visualizar para consultarla aquí."}</p>
                <button type="button" onClick={() => setActiveStep("visualizar")}
                  className="min-h-11 text-sm font-semibold text-[#013144] underline">Volver a propuestas</button>
              </div>
            )}
            {canTrackWork && <ProgressPanel
              project={project}
              session={session}
              approvedVariant={approvedVariant}
              photos={photos}
              uploading={uploadingPhotos}
              canUpload={trackingAccess?.can_upload === true}
              onUpload={uploadPhotos}
              onCompare={setCompare}
            />}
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
              initialMode={compare.scopeRegions?.length ? "side" : "slider"}
            />
          )}
          {!!compare?.scopeRegions?.length && <section aria-label="Intervención usada en esta propuesta" className="mt-4 space-y-2">
            <h3 className="text-sm font-semibold text-[#013144]">Marcas usadas para generar</h3>
            <ProposalScopeReview url={compare.beforeUrl} regions={compare.scopeRegions} />
            <button type="button" onClick={() => { setCompare(null); setActiveStep("disenar"); }}
              className="min-h-11 text-sm font-semibold text-[#013144] underline">Modificar diseño</button>
          </section>}
        </DialogContent>
      </Dialog>

      <FullImagePreview image={imagePreview} onClose={() => setImagePreview(null)} />

      <Dialog open={proposalConfirm} onOpenChange={setProposalConfirm}>
        <DialogContent className="max-h-[90dvh] max-w-md overflow-auto">
          <DialogHeader>
            <DialogTitle>Confirmar propuesta visual</DialogTitle>
            <DialogDescription>Se generará una imagen de las zonas resaltadas. Se consume una generación.</DialogDescription>
          </DialogHeader>
          <ProposalScopeReview url={pickFile(fileMap, "source", activeImage?.id, activeImage?.file_url)} regions={proposalTargets}
            getRegionStorage={(region) => selectedStorage || storageForRegion(region)}
            details={scopeDetails} />
          {scopeDetails && <p className="text-sm text-slate-700">Si algún objeto dentro de la zona debe permanecer o reubicarse, indícalo en Diseñar antes de generar.</p>}
          {operation === "construct" && needsRailingReview && <p className="text-sm text-slate-700">
            Si la foto incluye un barandal u otro elemento de protección contra caídas, pide una revisión profesional del uso exterior, anclaje y normativa antes de cotizar o ejecutar.
          </p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setProposalConfirm(false)} className="min-h-11 px-3 text-sm font-semibold text-slate-700">Cancelar</button>
            <button type="button" onClick={handleGenerate} className="min-h-11 rounded-lg bg-[#013144] px-4 text-sm font-semibold text-white">Confirmar generación</button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Quitar figura</DialogTitle></DialogHeader>
          <p className="text-sm text-slate-700">Se quita del diseño actual. Puedes deshacer el cambio antes de guardar.</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPendingDelete(null)} className="min-h-11 px-3 text-sm font-semibold">Cancelar</button>
            <button type="button" onClick={() => {
              applyRegions(regions.filter((region) => (region.localKey || region.id) !== pendingDelete));
              setPendingDelete(null);
            }} className="min-h-11 rounded-lg bg-red-800 px-3 text-sm font-semibold text-white">Quitar figura</button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!approveTarget} onOpenChange={(o) => !o && !approvalRequest.current && setApproveTarget(null)}>
        <DialogContent className="max-w-md max-h-[92dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>Aprobar propuesta</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {approveTarget && (
              <img
                src={pickFile(fileMap, "variant", approveTarget.id, approveTarget.image_url)}
                alt={approveTarget.variant_label}
                className="max-h-[38dvh] w-full rounded-lg bg-slate-100 object-contain"
              />
            )}
            <p className="text-sm text-gray-700">
              Confirmas <strong>{approveTarget?.variant_label}</strong> como propuesta aprobada. Quedará vinculada al proyecto para compararla con la obra terminada.
            </p>
            <p className="text-[11px] text-gray-500">
              Visualización conceptual sujeta a validación técnica, materiales, medidas y condiciones de obra.
            </p>
            {approvalError && <p role="alert" className="text-sm text-red-700">{approvalError}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={() => setApproveTarget(null)} disabled={busyId === approveTarget?.id} className="min-h-11 flex-1 rounded-lg border border-gray-200 text-sm font-semibold text-gray-600 disabled:opacity-50">
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmApprove}
                disabled={busyId === approveTarget?.id}
                className="min-h-11 flex-1 rounded-lg text-sm font-bold text-white disabled:opacity-60"
                style={{ backgroundColor: "#2E9E5B" }}
              >
                {busyId === approveTarget?.id ? "Guardando…" : "Aprobar e ir a Etapas"}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

export function usePhotoInterventionElements(sessionId, photoId) {
  const { data: scenes = [] } = useQuery({
    queryKey: ["visual-scenes", sessionId, photoId],
    queryFn: () => base44.entities.VisualScene.filter(
      { visual_session_id: sessionId, source_image_id: photoId }, "-created_date",
    ),
    enabled: !!sessionId && !!photoId,
  });
  const scene = scenes.find((item) => !item.is_deleted && item.source_image_id === photoId);
  const { data: elements = [] } = useQuery({
    queryKey: ["scene-elements", scene?.id],
    queryFn: () => base44.entities.BuildingElement.filter(
      { visual_scene_id: scene.id, is_deleted: { $ne: true } }, "created_date",
    ),
    enabled: !!scene?.id,
  });
  return { scene, elements };
}

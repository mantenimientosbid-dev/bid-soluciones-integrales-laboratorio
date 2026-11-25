import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

const asList = (response) => Array.isArray(response) ? response : (response?.items || []);

export default function useConstructionTypologies() {
  return useQuery({
    queryKey: ["construction-typologies"],
    queryFn: () => base44.entities.ConstructionTypology.filter({ active: true }, "order").then(asList),
    staleTime: 60000,
  });
}

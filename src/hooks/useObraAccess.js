import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

// Acceso a la bandeja de asignación de obras (admin o arquitecto).
// Verificado en backend (fail-closed).
export function useObraAccess() {
  return useQuery({
    queryKey: ["obra-access"],
    queryFn: async () => {
      const r = await base44.functions.invoke("getObraAccess", {});
      return r?.data ?? r;
    },
    retry: false,
    staleTime: 60_000,
  });
}
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

// Determina si el usuario actual es un técnico ACTIVO (no admin).
// Usa la función segura getMyTechnicianProfile (lectura service-role por email).
export function useBiderRole(user) {
  const enabled = !!user && user.role !== "admin";
  const { data, isLoading } = useQuery({
    queryKey: ["my-technician-profile", user?.email],
    queryFn: async () => { const res = await base44.functions.invoke("getMyTechnicianProfile", {}); return res.data; },
    enabled,
    staleTime: 60_000,
  });
  const isTechnician = !!data?.is_technician && !!data?.active;
  return { isTechnician, profile: data, loadingRole: enabled && isLoading };
}
import React from "react";
import AdminSidebar from "../components/AdminSidebar";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Camera } from "lucide-react";

export default function AdminHomeScan() {
  const { data: scans = [] } = useQuery({
    queryKey: ["admin-homescans"],
    queryFn: () => base44.entities.HomeScan.list("-created_date", 100),
  });

  const completed = scans.filter(s => s.status === "completed");
  const pending = scans.filter(s => s.status !== "completed");

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0 md:ml-[220px] pt-16 md:pt-0">
        <div className="px-6 pt-7 pb-4 flex items-center gap-3">
          <Camera className="w-6 h-6 text-gray-400" />
          <h1 className="text-2xl font-extrabold text-gray-900">HomeScan</h1>
        </div>
        <div className="px-6 pb-8 space-y-5">
          {/* Stats */}
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: "Total escaneos", value: scans.length },
              { label: "Completados", value: completed.length },
              { label: "Pendientes", value: pending.length },
            ].map(({ label, value }) => (
              <div key={label} className="bg-white rounded-xl p-4" style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.06)" }}>
                <p className="text-2xl font-extrabold" style={{ color: "#013144" }}>{value}</p>
                <p className="text-xs text-gray-400 mt-0.5">{label}</p>
              </div>
            ))}
          </div>

          {/* Table */}
          <div className="bg-white rounded-xl overflow-hidden" style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.07)" }}>
            <div className="px-5 py-4 border-b border-gray-100">
              <h2 className="font-bold text-gray-800">Todos los escaneos</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs text-gray-400 uppercase tracking-wide">
                  <tr>
                    <th className="text-left px-5 py-3">Cliente</th>
                    <th className="text-left px-4 py-3">Estado</th>
                    <th className="text-left px-4 py-3">Plan</th>
                    <th className="text-left px-4 py-3">Fecha</th>
                    <th className="text-right px-5 py-3">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {scans.length === 0 && (
                    <tr><td colSpan={5} className="text-center py-10 text-gray-400">Sin escaneos registrados</td></tr>
                  )}
                  {scans.map(s => (
                    <tr key={s.id} className="border-t border-gray-50 hover:bg-gray-50 transition-colors">
                      <td className="px-5 py-3 font-medium text-gray-800">{s.owner_email}</td>
                      <td className="px-4 py-3">
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full capitalize"
                          style={s.status === "completed"
                            ? { backgroundColor: "#DCFCE7", color: "#15803D" }
                            : { backgroundColor: "#FEF9C3", color: "#92400E" }}>
                          {s.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-500">{s.selected_plan || "—"}</td>
                      <td className="px-4 py-3 text-gray-500">{s.scheduled_date || "—"}</td>
                      <td className="px-5 py-3 text-right font-bold" style={{ color: "#013144" }}>
                        {s.total_price ? `$${s.total_price.toLocaleString()}` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
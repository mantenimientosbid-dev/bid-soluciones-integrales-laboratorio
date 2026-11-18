import React, { useState } from "react";
import AdminSidebar from "@/components/AdminSidebar";
import AdminDashboard from "./AdminDashboard";
import AdminAnalytics from "./AdminAnalytics";
import OpsReports from "./OpsReports";
import CompartirCatalogoModal from "@/components/pipeline/CompartirCatalogoModal";
import { LayoutDashboard, BarChart2, FileText, Share2 } from "lucide-react";

const TABS = [
  { key: "resumen",   label: "Resumen",   icon: LayoutDashboard, Component: AdminDashboard },
  { key: "analytics", label: "Analytics", icon: BarChart2,        Component: AdminAnalytics },
  { key: "reportes",  label: "Reportes",  icon: FileText,         Component: OpsReports },
];

export default function AdminInicio() {
  const [activeTab, setActiveTab] = useState("resumen");
  const [compartirOpen, setCompartirOpen] = useState(false);
  const ActiveComponent = TABS.find(t => t.key === activeTab)?.Component || AdminDashboard;

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0 md:ml-[220px] pt-16 md:pt-0">
        {/* Tab bar */}
        <div className="sticky top-0 z-30 flex items-center gap-1.5 px-3 md:px-5 py-2"
          style={{ backgroundColor: "#013144" }}>
          {TABS.map(tab => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                style={{
                  backgroundColor: isActive ? "#FFCC16" : "transparent",
                  color: isActive ? "#013144" : "rgba(255,255,255,0.7)",
                }}
              >
                <tab.icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
        {/* Active tab content */}
        <div className="flex-1">
          <ActiveComponent embedded />
        </div>
      </div>

      {/* Floating "Compartir catálogo" button */}
      <button
        onClick={() => setCompartirOpen(true)}
        className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 flex items-center gap-2 px-5 py-3 rounded-full shadow-lg transition-all hover:scale-105 active:scale-95"
        style={{ backgroundColor: "#FFCC16", color: "#013144" }}
      >
        <Share2 className="w-5 h-5" />
        <span className="text-sm font-bold">Compartir catálogo</span>
      </button>

      <CompartirCatalogoModal open={compartirOpen} onClose={() => setCompartirOpen(false)} />
    </div>
  );
}
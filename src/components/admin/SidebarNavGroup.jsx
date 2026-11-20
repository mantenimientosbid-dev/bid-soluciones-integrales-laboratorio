import React from "react";
import { ChevronDown } from "lucide-react";
import SidebarNavLink from "@/components/admin/SidebarNavLink";

export default function SidebarNavGroup({ group, open, onToggle, activeTo, onNavigate, badges }) {
  const hasActive = group.items.some((i) => i.to === activeTo);

  return (
    <div className="mb-1">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full flex items-center gap-2 rounded-lg transition-colors"
        style={{
          padding: "8px 12px",
          color: hasActive ? "#FFCC16" : "rgba(255,255,255,0.45)",
        }}
        onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.06)"; }}
        onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "transparent"; }}
      >
        <span style={{ fontSize: 10, letterSpacing: "0.08em", fontWeight: 700 }}>
          {group.title.toUpperCase()}
        </span>
        <ChevronDown
          className="w-3.5 h-3.5 ml-auto shrink-0 transition-transform"
          style={{ transform: open ? "rotate(0deg)" : "rotate(-90deg)" }}
        />
      </button>

      <div className="space-y-0.5" style={{ display: open ? "block" : "none" }}>
        {group.items.map((item) => (
          <SidebarNavLink
            key={item.to}
            item={item}
            isActive={item.to === activeTo}
            onNavigate={onNavigate}
            badge={item.badgeKey ? badges[item.badgeKey] : 0}
          />
        ))}
      </div>
    </div>
  );
}
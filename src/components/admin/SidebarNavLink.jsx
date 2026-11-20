import React from "react";
import { Link } from "react-router-dom";

export default function SidebarNavLink({ item, isActive, onNavigate, badge = 0 }) {
  const Icon = item.icon;
  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      className="flex items-center gap-3 text-sm transition-all"
      style={{
        padding: "9px 14px",
        borderRadius: 8,
        backgroundColor: isActive ? "#FFCC16" : "transparent",
        color: isActive ? "#013144" : "rgba(255,255,255,0.85)",
        fontWeight: isActive ? 700 : 500,
      }}
      onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.08)"; }}
      onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.backgroundColor = "transparent"; }}
    >
      <Icon className="w-4 h-4 shrink-0" style={{ opacity: isActive ? 1 : 0.7 }} />
      <span className="truncate">{item.label}</span>
      {badge > 0 && (
        <span
          className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center"
          style={
            item.badgeKey === "notifications"
              ? { backgroundColor: "#EF4444", color: "#fff", fontSize: 10, fontWeight: 700 }
              : { backgroundColor: "#FFCC16", color: "#013144", fontSize: 10, fontWeight: 800 }
          }
        >
          {badge > 9 ? "9+" : badge}
        </span>
      )}
    </Link>
  );
}
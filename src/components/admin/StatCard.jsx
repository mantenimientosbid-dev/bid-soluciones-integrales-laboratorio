import React from "react";

export default function StatCard({ title, value, icon: Icon, trend, color }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-5 hover:shadow-md transition-all">
      <div className="flex items-start justify-between mb-3">
        <div className={`w-10 h-10 rounded-xl ${color} flex items-center justify-center`}>
          <Icon className="w-5 h-5 text-white" />
        </div>
        {trend && (
          <span className="text-xs font-semibold text-green-600 bg-green-50 px-2 py-1 rounded-full">
            {trend}
          </span>
        )}
      </div>
      <p className="text-2xl font-extrabold text-[#0A1628]">{value}</p>
      <p className="text-sm text-gray-500 mt-0.5">{title}</p>
    </div>
  );
}
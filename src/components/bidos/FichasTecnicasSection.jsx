import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { FileText, ExternalLink, Trash2, ChevronDown, ChevronUp, Boxes, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import ImportarFichaTecnicaModal from "@/components/bidos/ImportarFichaTecnicaModal";

const BID_NAVY = "#013144";

export default function FichasTecnicasSection() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const { data: fichas = [] } = useQuery({
    queryKey: ["bidos-fichas-tecnicas"],
    queryFn: () => base44.entities.FichaTecnicaProveedor.list("-created_date", 200),
  });

  const remove = async (f) => {
    if (!confirm(`¿Eliminar la ficha técnica de ${f.supplier_name || "este proveedor"}?`)) return;
    await base44.entities.FichaTecnicaProveedor.delete(f.id);
    qc.invalidateQueries({ queryKey: ["bidos-fichas-tecnicas"] });
  };

  return (
    <div className="mt-6">
      <div className="flex items-center justify-between gap-2">
        <button onClick={() => setOpen(o => !o)} className="flex-1 flex items-center justify-between px-4 py-3 rounded-xl border bg-white" style={{ borderColor: "#E5E7EB" }}>
          <span className="flex items-center gap-2 text-sm font-bold" style={{ color: BID_NAVY }}>
            <FileText className="w-4 h-4" /> Fichas técnicas de proveedores
            <span className="ml-1 text-xs font-normal text-gray-500">({fichas.length})</span>
          </span>
          {open ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
        </button>
        <Button onClick={() => setImportOpen(true)} variant="outline" className="shrink-0" style={{ borderColor: BID_NAVY, color: BID_NAVY }}>
          <Upload className="w-4 h-4 mr-1" /> Subir catálogo
        </Button>
      </div>
      {open && (
        <div className="mt-2 bg-white rounded-xl border overflow-hidden overflow-x-auto" style={{ borderColor: "#E5E7EB" }}>
          {fichas.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-gray-400">Sin fichas técnicas guardadas. Sube un catálogo PDF (con o sin precios) con el botón “Subir catálogo”.</p>
          ) : (
            <table className="w-full text-sm min-w-[640px]">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Proveedor</th>
                  <th className="text-left px-4 py-3 font-semibold">Archivo</th>
                  <th className="text-left px-4 py-3 font-semibold">Especificaciones</th>
                  <th className="text-right px-4 py-3 font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {fichas.map(f => (
                  <tr key={f.id} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">{f.supplier_name || "—"}</td>
                    <td className="px-4 py-3 text-gray-600">{f.file_name || "—"}</td>
                    <td className="px-4 py-3 text-gray-600">
                      <span className="inline-flex items-center gap-1 text-xs">
                        <Boxes className="w-3.5 h-3.5 text-gray-400" />
                        {f.categorias?.length || 0} categorías · {f.categorias?.reduce((a, c) => a + (c.modelos?.length || 0), 0) || 0} modelos
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {f.file_url && (
                        <a href={f.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex p-1.5 rounded hover:bg-gray-200" title="Ver archivo">
                          <ExternalLink className="w-4 h-4 text-gray-600" />
                        </a>
                      )}
                      <button onClick={() => remove(f)} className="inline-flex p-1.5 rounded hover:bg-red-50" title="Eliminar">
                        <Trash2 className="w-4 h-4 text-red-500" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      <ImportarFichaTecnicaModal open={importOpen} onOpenChange={setImportOpen} />
    </div>
  );
}
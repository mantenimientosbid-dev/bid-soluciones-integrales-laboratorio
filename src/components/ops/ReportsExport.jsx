import { jsPDF } from "jspdf";

const LOGO_URL = "https://media.base44.com/images/public/69b24036f78dc46ce6d92297/c2893e7c2_LOGOBLANCO-1.png";

/**
 * Genera un archivo .xlsx (SpreadsheetML 2003) con los encabezados y filas.
 * @param {string} filename
 * @param {string[]} headers
 * @param {Array<Array<string|number>>} dataRows
 */
export function exportExcel(filename, headers, dataRows) {
  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const toCell = (v) => {
    const n = Number(v);
    if (!isNaN(n) && v !== "" && typeof v !== "string") {
      return `<Number>${esc(v)}</Number>`;
    }
    if (typeof v === "number" || (!isNaN(parseFloat(v)) && isFinite(v) && /^-?\d+(\.\d+)?$/.test(String(v)))) {
      return `<Number>${esc(v)}</Number>`;
    }
    return `<String>${esc(v)}</String>`;
  };

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#013144" ss:Pattern="Solid"/>
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
  </Style>
  <Style ss:ID="Total">
   <Font ss:Bold="1"/>
   <Interior ss:Color="#FFCC16" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Reporte">
  <Table>
   <Row ss:StyleID="Header">
    ${headers.map(h => `<Cell><Data ss:Type="String">${esc(h)}</Data></Cell>`).join("\n    ")}
   </Row>
   ${dataRows.map(r => `   <Row>
    ${r.map(c => `<Cell><Data ss:Type="${typeof c === "number" || /^-?\d+(\.\d+)?$/.test(String(c)) ? "Number" : "String"}">${esc(c)}</Data></Cell>`).join("\n    ")}
   </Row>`).join("\n   ")}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".xlsx") ? filename : `${filename}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Genera un PDF con encabezado (logo + título + fecha) y una tabla formateada.
 * @param {string} title
 * @param {string[]} headers
 * @param {Array<Array<string|number>>} dataRows
 * @param {string} filename
 */
export async function exportPDF(title, headers, dataRows, filename) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 28;
  let y = 36;

  // Encabezado: banda azul
  doc.setFillColor(1, 49, 68);
  doc.rect(0, 0, pageW, 60, "F");

  // Logo
  try {
    const logoData = await fetch(LOGO_URL).then(r => r.blob()).then(blobToBase64);
    if (logoData) {
      doc.addImage(logoData, "PNG", margin, 12, 100, 36);
    }
  } catch (e) {
    // texto fallback
  }

  // Título
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("BID — Reporte de Operaciones", margin + 120, 28);

  // Subtítulo: tipo + fecha
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(255, 204, 22);
  doc.text(title, margin + 120, 44);

  // Fecha de generación (esquina derecha)
  const now = new Date();
  const fechaStr = now.toLocaleDateString("es-MX", { day: "2-digit", month: "long", year: "numeric" }) +
    " · " + now.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.text(`Generado: ${fechaStr}`, pageW - margin, 28, { align: "right" });

  y = 80;

  // Calcular anchos de columna
  const availW = pageW - margin * 2;
  const colCount = headers.length;
  const colW = Math.floor(availW / colCount);

  // Encabezados de tabla
  doc.setFillColor(1, 49, 68);
  doc.rect(margin, y - 12, availW, 22, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  let x = margin;
  headers.forEach((h, i) => {
    const w = i === colCount - 1 ? availW - (colW * (colCount - 1)) : colW;
    doc.text(String(h), x + 4, y + 2, { maxWidth: w - 6 });
    x += colW;
  });
  y += 14;

  // Filas
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  dataRows.forEach((row, idx) => {
    if (y > pageH - 40) {
      doc.addPage();
      y = 40;
      // repetir encabezados
      doc.setFillColor(1, 49, 68);
      doc.rect(margin, y - 12, availW, 22, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      let xx = margin;
      headers.forEach((h, i) => {
        const w = i === colCount - 1 ? availW - (colW * (colCount - 1)) : colW;
        doc.text(String(h), xx + 4, y + 2, { maxWidth: w - 6 });
        xx += colW;
      });
      y += 14;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
    }

    const isTotal = String(row[0] || "").toUpperCase().includes("TOTAL");
    if (isTotal) {
      doc.setFillColor(255, 204, 22);
      doc.rect(margin, y - 10, availW, 18, "F");
      doc.setTextColor(1, 49, 68);
      doc.setFont("helvetica", "bold");
    } else {
      if (idx % 2 === 0) {
        doc.setFillColor(245, 247, 250);
        doc.rect(margin, y - 10, availW, 18, "F");
      }
      doc.setTextColor(40, 40, 40);
      doc.setFont("helvetica", "normal");
    }

    let xx = margin;
    row.forEach((c, i) => {
      const w = i === colCount - 1 ? availW - (colW * (colCount - 1)) : colW;
      const txt = String(c ?? "");
      // Detectar si es número para alinear a la derecha
      const isNum = /^-?\$?[\d,.]+%?$/.test(txt.replace(/\s/g, ""));
      const align = isNum && i > 1 ? "right" : "left";
      const posX = align === "right" ? xx + w - 4 : xx + 4;
      doc.text(txt, posX, y + 2, { maxWidth: w - 6, align });
      xx += colW;
    });
    y += 18;
  });

  // Pie de página
  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  doc.text("BID Soluciones Integrales · Reporte confidencial", margin, pageH - 16);

  doc.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}

function blobToBase64(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}
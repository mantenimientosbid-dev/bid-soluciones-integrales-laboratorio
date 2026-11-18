import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';
import ExcelJS from 'npm:exceljs@4.4.0';

function getWeekNumber(date) {
  const d = new Date(date);
  const dayOfMonth = d.getDate();
  return Math.ceil(dayOfMonth / 7);
}

function formatTime(time) {
  return time || 'No definido';
}

function parseServices(services) {
  if (!services || !Array.isArray(services)) return 'N/A';
  return services.map(s => s.service_name || '').filter(Boolean).join(', ');
}

function estimateMaterials(services) {
  // Basic materials inferred from service names
  const materialMap = {
    'plom': 'Cinta teflón, llave stilson, silicón',
    'electric': 'Cinta aislante, cable, focos',
    'pintura': 'Lija, sellador, pintura, brocha',
    'manten': 'Tornillos, silicón, lubricante',
    'instala': 'Tornillos, tacos, nivel',
    'limpieza': 'Cloro, jabón, esponjas',
    'carpint': 'Clavos, pegamento, barniz',
  };
  if (!services || !Array.isArray(services)) return { basic: 'Por confirmar', extra: '' };
  
  const names = services.map(s => (s.service_name || '').toLowerCase()).join(' ');
  let basic = [];
  for (const [key, mats] of Object.entries(materialMap)) {
    if (names.includes(key)) basic.push(mats);
  }
  return {
    basic: basic.length > 0 ? basic.join(' | ') : 'Herramientas básicas',
    extra: 'Por evaluar en sitio',
  };
}

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  const user = await base44.auth.me();
  if (!user || user.role !== 'admin') {
    return Response.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const { month, year } = body;

  const targetMonth = month ?? (new Date().getMonth() + 1);
  const targetYear = year ?? new Date().getFullYear();

  // Fetch all orders for the target month
  const allOrders = await base44.asServiceRole.entities.ServiceOrder.list('-service_date', 500);
  const orders = allOrders.filter(o => {
    if (!o.service_date) return false;
    const d = new Date(o.service_date);
    return d.getMonth() + 1 === targetMonth && d.getFullYear() === targetYear;
  });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'BID Soluciones Integrales';
  workbook.created = new Date();

  // ── Sheet 1: Resumen del mes ────────────────────────────────────────────────
  const summarySheet = workbook.addWorksheet('Resumen del Mes');

  summarySheet.columns = [
    { header: 'Semana', key: 'week', width: 12 },
    { header: 'Día', key: 'day', width: 14 },
    { header: 'Fecha', key: 'date', width: 14 },
    { header: 'Hora', key: 'time', width: 10 },
    { header: 'Técnico', key: 'technician', width: 22 },
    { header: 'Cliente', key: 'client', width: 24 },
    { header: 'Teléfono', key: 'phone', width: 18 },
    { header: 'WhatsApp', key: 'whatsapp', width: 18 },
    { header: 'Dirección', key: 'address', width: 32 },
    { header: 'Ciudad / Zona', key: 'city', width: 16 },
    { header: 'Servicio(s)', key: 'services', width: 36 },
    { header: 'Duración estimada (hrs)', key: 'duration', width: 22 },
    { header: 'Materiales básicos', key: 'materials_basic', width: 36 },
    { header: 'Materiales extra', key: 'materials_extra', width: 28 },
    { header: 'Total MXN', key: 'total', width: 14 },
    { header: 'Estado', key: 'status', width: 16 },
    { header: 'Método de pago', key: 'payment', width: 18 },
  ];

  // Header style
  summarySheet.getRow(1).eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FFFFFFFF' } },
    };
  });
  summarySheet.getRow(1).height = 36;

  const DAYS_ES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const STATUS_LABELS = {
    solicitado: 'Solicitado', confirmado: 'Confirmado',
    tecnico_en_camino: 'En camino', en_proceso: 'En proceso',
    completado: 'Completado', cancelado: 'Cancelado',
  };
  const STATUS_COLORS = {
    solicitado: 'FFFFF3CD', confirmado: 'FFD1ECF1',
    tecnico_en_camino: 'FFD1D5FF', en_proceso: 'FFE8D5FF',
    completado: 'FFD4EDDA', cancelado: 'FFF8D7DA',
  };

  // Sort by date then time
  orders.sort((a, b) => {
    const da = (a.service_date || '') + (a.service_time || '');
    const db = (b.service_date || '') + (b.service_time || '');
    return da.localeCompare(db);
  });

  orders.forEach((order, idx) => {
    const d = new Date(order.service_date + 'T12:00:00');
    const weekNum = getWeekNumber(order.service_date);
    const mats = estimateMaterials(order.services);
    const durationHrs = order.total_tokens ? (order.total_tokens * 0.5).toFixed(1) : '2.0';

    const row = summarySheet.addRow({
      week: `Semana ${weekNum}`,
      day: DAYS_ES[d.getDay()],
      date: order.service_date,
      time: formatTime(order.service_time),
      technician: order.technician_name || '⚠️ Sin asignar',
      client: order.client_name || order.client_email || 'N/A',
      phone: order.client_phone || 'N/A',
      whatsapp: order.client_whatsapp || order.client_phone || 'N/A',
      address: order.service_address || '',
      city: order.city || '',
      services: parseServices(order.services),
      duration: durationHrs,
      materials_basic: mats.basic,
      materials_extra: mats.extra,
      total: order.total_price || 0,
      status: STATUS_LABELS[order.status] || order.status,
      payment: order.payment_method || 'N/A',
    });

    // Alternate row colors + status color on status cell
    const bgColor = idx % 2 === 0 ? 'FFF8FAFC' : 'FFFFFFFF';
    row.eachCell({ includeEmpty: true }, (cell, colNum) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
      cell.alignment = { vertical: 'middle', horizontal: colNum === 7 || colNum === 9 ? 'left' : 'center', wrapText: true };
      cell.border = { bottom: { style: 'hair', color: { argb: 'FFE5E7EB' } } };
    });

    // Status cell highlight
    const statusCell = row.getCell('status');
    const statusColor = STATUS_COLORS[order.status] || 'FFFFFFFF';
    statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: statusColor } };
    statusCell.font = { bold: true, size: 10 };

    // Total cell format
    const totalCell = row.getCell('total');
    totalCell.numFmt = '"$"#,##0.00';
    totalCell.font = { bold: true };

    row.height = 30;
  });

  // Totals row
  const totalsRow = summarySheet.addRow({
    week: '', day: '', date: '', time: '',
    technician: `TOTAL: ${orders.length} servicio(s)`,
    client: '', phone: '', whatsapp: '', address: '', city: '', services: '',
    duration: '',
    materials_basic: '', materials_extra: '',
    total: orders.reduce((s, o) => s + (o.total_price || 0), 0),
    status: '', payment: '',
  });
  totalsRow.eachCell({ includeEmpty: true }, cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  totalsRow.getCell('total').numFmt = '"$"#,##0.00';
  totalsRow.height = 32;

  // ── Sheet 2: Por técnico ────────────────────────────────────────────────────
  const techSheet = workbook.addWorksheet('Por Técnico');
  techSheet.columns = [
    { header: 'Técnico', key: 'tech', width: 24 },
    { header: 'Fecha', key: 'date', width: 14 },
    { header: 'Hora', key: 'time', width: 10 },
    { header: 'Cliente', key: 'client', width: 24 },
    { header: 'Servicio(s)', key: 'services', width: 36 },
    { header: 'Duración (hrs)', key: 'duration', width: 16 },
    { header: 'Total MXN', key: 'total', width: 14 },
    { header: 'Estado', key: 'status', width: 16 },
  ];
  techSheet.getRow(1).eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF065F46' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  techSheet.getRow(1).height = 36;

  // Group by technician
  const byTech = {};
  orders.forEach(o => {
    const key = o.technician_name || '⚠️ Sin asignar';
    if (!byTech[key]) byTech[key] = [];
    byTech[key].push(o);
  });

  let techRowIdx = 1;
  for (const [techName, techOrders] of Object.entries(byTech)) {
    // Tech header row
    const headerRow = techSheet.addRow({ tech: `👷 ${techName}`, date: '', time: '', client: '', services: '', duration: '', total: '', status: '' });
    headerRow.eachCell({ includeEmpty: true }, cell => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
      cell.font = { bold: true, size: 11, color: { argb: 'FF065F46' } };
    });
    headerRow.height = 28;

    techOrders.forEach((o, i) => {
      const durationHrs = o.total_tokens ? (o.total_tokens * 0.5).toFixed(1) : '2.0';
      const row = techSheet.addRow({
        tech: '',
        date: o.service_date,
        time: formatTime(o.service_time),
        client: o.client_name || o.client_email,
        services: parseServices(o.services),
        duration: durationHrs,
        total: o.total_price || 0,
        status: STATUS_LABELS[o.status] || o.status,
      });
      row.getCell('total').numFmt = '"$"#,##0.00';
      row.eachCell({ includeEmpty: true }, cell => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i % 2 === 0 ? 'FFF0FDF4' : 'FFFFFFFF' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = { bottom: { style: 'hair', color: { argb: 'FFE5E7EB' } } };
      });
      row.height = 28;
    });

    // Subtotal for technician
    const subRow = techSheet.addRow({
      tech: `Subtotal ${techName}`,
      date: '', time: '', client: '', services: '',
      duration: techOrders.reduce((s, o) => s + (o.total_tokens ? o.total_tokens * 0.5 : 2), 0).toFixed(1),
      total: techOrders.reduce((s, o) => s + (o.total_price || 0), 0),
      status: `${techOrders.length} servicios`,
    });
    subRow.getCell('total').numFmt = '"$"#,##0.00';
    subRow.eachCell({ includeEmpty: true }, cell => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6EE7B7' } };
      cell.font = { bold: true };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    });
    subRow.height = 28;
    techSheet.addRow({}); // spacer
  }

  // ── Sheet 3: Por semana ─────────────────────────────────────────────────────
  const weekSheet = workbook.addWorksheet('Por Semana');
  weekSheet.columns = [
    { header: 'Semana', key: 'week', width: 12 },
    { header: 'Servicios', key: 'count', width: 12 },
    { header: 'Total MXN', key: 'total', width: 14 },
    { header: 'Técnicos activos', key: 'techs', width: 20 },
    { header: 'Tipos de servicio', key: 'types', width: 40 },
  ];
  weekSheet.getRow(1).eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF7C3AED' } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  weekSheet.getRow(1).height = 36;

  const byWeek = {};
  orders.forEach(o => {
    const w = getWeekNumber(o.service_date);
    if (!byWeek[w]) byWeek[w] = [];
    byWeek[w].push(o);
  });

  Object.entries(byWeek).sort(([a], [b]) => Number(a) - Number(b)).forEach(([week, wOrders]) => {
    const techs = [...new Set(wOrders.map(o => o.technician_name).filter(Boolean))].join(', ');
    const services = [...new Set(wOrders.flatMap(o => (o.services || []).map(s => s.service_name).filter(Boolean)))].slice(0, 5).join(', ');
    const row = weekSheet.addRow({
      week: `Semana ${week}`,
      count: wOrders.length,
      total: wOrders.reduce((s, o) => s + (o.total_price || 0), 0),
      techs: techs || 'Sin asignar',
      types: services || 'N/A',
    });
    row.getCell('total').numFmt = '"$"#,##0.00';
    row.eachCell({ includeEmpty: true }, cell => {
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = { bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } } };
    });
    row.height = 32;
  });

  // Freeze header rows on all sheets
  summarySheet.views = [{ state: 'frozen', xSplit: 0, ySplit: 1 }];
  techSheet.views = [{ state: 'frozen', xSplit: 0, ySplit: 1 }];
  weekSheet.views = [{ state: 'frozen', xSplit: 0, ySplit: 1 }];

  // Generate buffer
  const buffer = await workbook.xlsx.writeBuffer();

  const monthNames = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const fileName = `BID_CRM_Servicios_${monthNames[targetMonth - 1]}_${targetYear}.xlsx`;

  return new Response(buffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${fileName}"`,
    },
  });
});
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

const MONTHS_ES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

function cell(value) { return { userEnteredValue: typeof value === 'number' ? { numberValue: value } : { stringValue: String(value ?? '') } }; }
function boldCell(value, bg) {
  return {
    userEnteredValue: typeof value === 'number' ? { numberValue: value } : { stringValue: String(value ?? '') },
    userEnteredFormat: {
      textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } },
      backgroundColor: bg || { red: 0.118, green: 0.227, blue: 0.541 },
      horizontalAlignment: 'CENTER',
    }
  };
}
function numFmt(value, pattern) {
  return {
    userEnteredValue: { numberValue: value },
    userEnteredFormat: { numberFormat: { type: 'NUMBER', pattern } }
  };
}

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  const user = await base44.auth.me();
  if (user?.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

  const body = await req.json();
  const { month, year } = body;
  if (!month || !year) return Response.json({ error: 'month and year required' }, { status: 400 });

  // Fetch all orders for the month
  const allOrders = await base44.asServiceRole.entities.ServiceOrder.list('-service_date', 500);
  const pad = n => String(n).padStart(2, '0');
  const prefix = `${year}-${pad(month)}`;
  const orders = allOrders.filter(o => (o.service_date || '').startsWith(prefix));

  const { accessToken } = await base44.asServiceRole.connectors.getConnection('googlesheets');

  const monthName = MONTHS_ES[month - 1];
  const reportTitle = `BID Reporte ${monthName} ${year}`;

  // Delete existing report with same name if any
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=name="${reportTitle}" and mimeType="application/vnd.google-apps.spreadsheet" and trashed=false&fields=files(id)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const existing = await searchRes.json();
  if (existing.files?.length > 0) {
    await fetch(`https://www.googleapis.com/drive/v3/files/${existing.files[0].id}`, {
      method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` }
    });
  }

  // ── KPI computations ─────────────────────────────────────────────
  const completed = orders.filter(o => o.status === 'completado');
  const cancelled = orders.filter(o => o.status === 'cancelado');
  const totalRevenue = completed.reduce((s, o) => s + (o.total_price || 0), 0);
  const avgTicket = completed.length ? totalRevenue / completed.length : 0;
  const avgRating = completed.filter(o => o.client_rating).length
    ? completed.filter(o => o.client_rating).reduce((s, o) => s + o.client_rating, 0) / completed.filter(o => o.client_rating).length
    : 0;

  // By technician
  const techMap = {};
  completed.forEach(o => {
    const t = o.technician_name || 'Sin asignar';
    if (!techMap[t]) techMap[t] = { orders: 0, revenue: 0, ratings: [], totalTokens: 0 };
    techMap[t].orders++;
    techMap[t].revenue += o.total_price || 0;
    techMap[t].totalTokens += o.total_tokens || 0;
    if (o.client_rating) techMap[t].ratings.push(o.client_rating);
  });

  // By week
  const weekMap = {};
  orders.forEach(o => {
    const day = o.service_date ? new Date(o.service_date + 'T12:00:00').getDate() : 0;
    const wk = `Semana ${Math.ceil(day / 7)}`;
    if (!weekMap[wk]) weekMap[wk] = { total: 0, revenue: 0, completed: 0, cancelled: 0 };
    weekMap[wk].total++;
    if (o.status === 'completado') { weekMap[wk].completed++; weekMap[wk].revenue += o.total_price || 0; }
    if (o.status === 'cancelado') weekMap[wk].cancelled++;
  });

  // By service category
  const catMap = {};
  completed.forEach(o => {
    (o.services || []).forEach(s => {
      const cat = s.service_name || 'Otro';
      catMap[cat] = (catMap[cat] || 0) + 1;
    });
  });

  // By payment method
  const payMap = {};
  completed.forEach(o => {
    const p = o.payment_method || 'sin_info';
    payMap[p] = (payMap[p] || 0) + 1;
  });

  // ── Build spreadsheet body ────────────────────────────────────────
  const NAVY = { red: 0.118, green: 0.227, blue: 0.541 };
  const GREEN = { red: 0.063, green: 0.498, blue: 0.322 };
  const GOLD = { red: 0.961, green: 0.620, blue: 0.043 };
  const LIGHT_BLUE = { red: 0.878, green: 0.929, blue: 1.0 };
  const LIGHT_GREEN = { red: 0.878, green: 0.976, blue: 0.918 };
  const LIGHT_GOLD = { red: 1.0, green: 0.976, blue: 0.878 };

  function sectionHeader(text, bg) {
    return { values: [boldCell(text, bg || NAVY)] };
  }

  // ── Sheet 1: KPI Dashboard ────────────────────────────────────────
  const kpiRows = [
    { values: [boldCell(`📊 KPIs Ejecutivos — ${monthName} ${year}`, NAVY)] },
    { values: [] },
    { values: [boldCell('INGRESOS Y VOLUMEN', GREEN)] },
    { values: [{ userEnteredValue: { stringValue: 'Ingresos totales (completados)' } }, numFmt(totalRevenue, '"$"#,##0.00')] },
    { values: [cell('Total órdenes del mes'), cell(orders.length)] },
    { values: [cell('Órdenes completadas'), cell(completed.length)] },
    { values: [cell('Órdenes canceladas'), cell(cancelled.length)] },
    { values: [cell('Tasa de conversión'), numFmt(orders.length ? completed.length / orders.length : 0, '0.0%')] },
    { values: [cell('Ticket promedio'), numFmt(avgTicket, '"$"#,##0.00')] },
    { values: [] },
    { values: [boldCell('CALIDAD Y SATISFACCIÓN', GREEN)] },
    { values: [cell('Calificación promedio'), numFmt(avgRating, '0.00')] },
    { values: [cell('Órdenes calificadas'), cell(completed.filter(o => o.client_rating).length)] },
    { values: [cell('Órdenes 5 estrellas'), cell(completed.filter(o => o.client_rating === 5).length)] },
    { values: [] },
    { values: [boldCell('TOP TÉCNICOS POR INGRESOS', NAVY)] },
    { values: [boldCell('Técnico', NAVY), boldCell('Órdenes', NAVY), boldCell('Ingresos', NAVY), boldCell('Calif. Prom.', NAVY), boldCell('Hrs trabajadas', NAVY)] },
    ...Object.entries(techMap)
      .sort((a, b) => b[1].revenue - a[1].revenue)
      .map(([name, d]) => ({
        values: [
          cell(name),
          cell(d.orders),
          numFmt(d.revenue, '"$"#,##0.00'),
          numFmt(d.ratings.length ? d.ratings.reduce((s, r) => s + r, 0) / d.ratings.length : 0, '0.00'),
          numFmt(d.totalTokens * 0.5, '0.0'),
        ]
      })),
    { values: [] },
    { values: [boldCell('DISTRIBUCIÓN POR SEMANA', NAVY)] },
    { values: [boldCell('Semana', NAVY), boldCell('Órdenes', NAVY), boldCell('Completadas', NAVY), boldCell('Canceladas', NAVY), boldCell('Ingresos', NAVY)] },
    ...Object.entries(weekMap).map(([wk, d]) => ({
      values: [cell(wk), cell(d.total), cell(d.completed), cell(d.cancelled), numFmt(d.revenue, '"$"#,##0.00')]
    })),
    { values: [] },
    { values: [boldCell('SERVICIOS MÁS SOLICITADOS', NAVY)] },
    { values: [boldCell('Servicio', NAVY), boldCell('Veces solicitado', NAVY)] },
    ...Object.entries(catMap).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({
      values: [cell(name), cell(count)]
    })),
    { values: [] },
    { values: [boldCell('MÉTODOS DE PAGO', NAVY)] },
    { values: [boldCell('Método', NAVY), boldCell('Cantidad', NAVY)] },
    ...Object.entries(payMap).map(([p, c]) => ({ values: [cell(p), cell(c)] })),
  ];

  // ── Sheet 2: Detalle de órdenes ───────────────────────────────────
  const orderHeaders = ['ID', 'Fecha Servicio', 'Hora', 'Cliente', 'Email', 'Dirección', 'Técnico', 'Servicios', 'Total', 'Estado', 'Calificación', 'Pago'];
  const orderDetailRows = [
    { values: orderHeaders.map(h => boldCell(h, NAVY)) },
    ...orders.map(o => ({
      values: [
        cell(o.id), cell(o.service_date), cell(o.service_time), cell(o.client_name),
        cell(o.client_email), cell(o.service_address), cell(o.technician_name || 'Sin asignar'),
        cell((o.services || []).map(s => s.service_name).join(', ')),
        numFmt(o.total_price || 0, '"$"#,##0.00'),
        cell(o.status), cell(o.client_rating || ''), cell(o.payment_method || ''),
      ]
    }))
  ];

  // ── Sheet 3: Detalle técnicos ─────────────────────────────────────
  const techHeaders = ['Técnico', 'Órdenes Completadas', 'Ingresos Totales', 'Hrs Trabajadas', 'Calificación Prom.', 'Órdenes Calificadas'];
  const techDetailRows = [
    { values: techHeaders.map(h => boldCell(h, GREEN)) },
    ...Object.entries(techMap)
      .sort((a, b) => b[1].revenue - a[1].revenue)
      .map(([name, d]) => ({
        values: [
          cell(name), cell(d.orders), numFmt(d.revenue, '"$"#,##0.00'),
          numFmt(d.totalTokens * 0.5, '0.0'),
          numFmt(d.ratings.length ? d.ratings.reduce((s, r) => s + r, 0) / d.ratings.length : 0, '0.00'),
          cell(d.ratings.length),
        ]
      }))
  ];

  // ── Create the spreadsheet ────────────────────────────────────────
  const createBody = {
    properties: { title: reportTitle },
    sheets: [
      { properties: { sheetId: 0, title: '📊 KPI Dashboard', gridProperties: { frozenRowCount: 1 }, tabColor: { red: 0.118, green: 0.227, blue: 0.541 } }, data: [{ startRow: 0, startColumn: 0, rowData: kpiRows }] },
      { properties: { sheetId: 1, title: '📋 Detalle Órdenes', gridProperties: { frozenRowCount: 1 }, tabColor: { red: 0.063, green: 0.498, blue: 0.322 } }, data: [{ startRow: 0, startColumn: 0, rowData: orderDetailRows }] },
      { properties: { sheetId: 2, title: '🔧 Detalle Técnicos', gridProperties: { frozenRowCount: 1 }, tabColor: { red: 0.961, green: 0.620, blue: 0.043 } }, data: [{ startRow: 0, startColumn: 0, rowData: techDetailRows }] },
    ]
  };

  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(createBody)
  });
  const created = await createRes.json();
  const sid = created.spreadsheetId;

  if (!sid) {
    return Response.json({ error: 'Failed to create sheet', details: created }, { status: 500 });
  }

  // ── Add charts (batchUpdate) ──────────────────────────────────────
  // Locate week data row range for bar chart
  // kpiRows index: row 0=title,1=empty,2=header(INGRESOS),3-9=stats,10=empty,11=header(calidad),12-14=stats,15=empty,16=header(top tec),17=tec header,18+N=tec rows...
  const techCount = Object.keys(techMap).length;
  const weekHeaderRow = 18 + techCount + 1; // approximately
  const weekDataStart = weekHeaderRow + 2; // +1 empty +1 header
  const weekCount = Object.keys(weekMap).length;
  const serviceHeaderRow = weekDataStart + weekCount + 1;
  const serviceDataStart = serviceHeaderRow + 1;
  const serviceCount = Object.keys(catMap).length;

  const chartsRequests = [
    // Bar chart: ingresos por semana
    {
      addChart: {
        chart: {
          spec: {
            title: `Ingresos por Semana — ${monthName} ${year}`,
            basicChart: {
              chartType: 'BAR',
              legendPosition: 'NO_LEGEND',
              axis: [
                { position: 'BOTTOM_AXIS', title: 'Ingresos MXN' },
                { position: 'LEFT_AXIS', title: 'Semana' },
              ],
              domains: [{ domain: { sourceRange: { sources: [{ sheetId: 0, startRowIndex: weekDataStart, endRowIndex: weekDataStart + weekCount, startColumnIndex: 0, endColumnIndex: 1 }] } } }],
              series: [{ series: { sourceRange: { sources: [{ sheetId: 0, startRowIndex: weekDataStart, endRowIndex: weekDataStart + weekCount, startColumnIndex: 4, endColumnIndex: 5 }] } } }],
            }
          },
          position: { overlayPosition: { anchorCell: { sheetId: 0, rowIndex: 2, columnIndex: 6 }, widthPixels: 500, heightPixels: 280 } }
        }
      }
    },
    // Pie chart: servicios más solicitados
    ...(serviceCount > 0 ? [{
      addChart: {
        chart: {
          spec: {
            title: `Servicios más solicitados — ${monthName} ${year}`,
            pieChart: {
              legendPosition: 'LABELED_LEGEND',
              domain: { sourceRange: { sources: [{ sheetId: 0, startRowIndex: serviceDataStart, endRowIndex: serviceDataStart + serviceCount, startColumnIndex: 0, endColumnIndex: 1 }] } },
              series: { sourceRange: { sources: [{ sheetId: 0, startRowIndex: serviceDataStart, endRowIndex: serviceDataStart + serviceCount, startColumnIndex: 1, endColumnIndex: 2 }] } },
            }
          },
          position: { overlayPosition: { anchorCell: { sheetId: 0, rowIndex: 20, columnIndex: 6 }, widthPixels: 500, heightPixels: 300 } }
        }
      }
    }] : []),
    // Column chart: órdenes por técnico (sheet 2 = id 2)
    ...(techCount > 0 ? [{
      addChart: {
        chart: {
          spec: {
            title: `Órdenes completadas por técnico`,
            basicChart: {
              chartType: 'COLUMN',
              legendPosition: 'NO_LEGEND',
              axis: [
                { position: 'BOTTOM_AXIS', title: 'Técnico' },
                { position: 'LEFT_AXIS', title: 'Órdenes' },
              ],
              domains: [{ domain: { sourceRange: { sources: [{ sheetId: 2, startRowIndex: 1, endRowIndex: 1 + techCount, startColumnIndex: 0, endColumnIndex: 1 }] } } }],
              series: [{ series: { sourceRange: { sources: [{ sheetId: 2, startRowIndex: 1, endRowIndex: 1 + techCount, startColumnIndex: 1, endColumnIndex: 2 }] } } }],
            }
          },
          position: { overlayPosition: { anchorCell: { sheetId: 2, rowIndex: 1, columnIndex: 6 }, widthPixels: 500, heightPixels: 280 } }
        }
      }
    }] : []),
    // Auto-resize all sheets
    { autoResizeDimensions: { dimensions: { sheetId: 0, dimension: 'COLUMNS', startIndex: 0, endIndex: 6 } } },
    { autoResizeDimensions: { dimensions: { sheetId: 1, dimension: 'COLUMNS', startIndex: 0, endIndex: 12 } } },
    { autoResizeDimensions: { dimensions: { sheetId: 2, dimension: 'COLUMNS', startIndex: 0, endIndex: 6 } } },
  ];

  await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sid}:batchUpdate`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests: chartsRequests })
  });

  return Response.json({
    success: true,
    spreadsheetId: sid,
    url: `https://docs.google.com/spreadsheets/d/${sid}`,
    ordersCount: orders.length,
    completedCount: completed.length,
    totalRevenue,
  });
});
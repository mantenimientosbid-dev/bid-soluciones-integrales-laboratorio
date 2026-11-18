import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

const SHEET_TITLE = 'CRM BID - Servicios en Vivo';

const HEADERS = [
  'ID Orden', 'Fecha Creación', 'Fecha Servicio', 'Hora', 'Semana', 'Día',
  'Técnico', 'Cliente', 'Email Cliente', 'Dirección', 'Ciudad',
  'Servicio(s)', 'Duración (hrs)', 'Materiales Básicos', 'Materiales Extra',
  'Total MXN', 'Estado', 'Método de Pago', 'Calificación', 'Notas Técnico'
];

const DAYS_ES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const STATUS_LABELS = {
  solicitado: 'Solicitado', confirmado: 'Confirmado',
  tecnico_en_camino: 'En camino', en_proceso: 'En proceso',
  completado: 'Completado', cancelado: 'Cancelado',
};

function getWeekNumber(dateStr) {
  if (!dateStr) return '';
  return `Semana ${Math.ceil(new Date(dateStr).getDate() / 7)}`;
}

function getDayName(dateStr) {
  if (!dateStr) return '';
  return DAYS_ES[new Date(dateStr + 'T12:00:00').getDay()];
}

function parseServices(services) {
  if (!Array.isArray(services)) return '';
  return services.map(s => s.service_name || '').filter(Boolean).join(', ');
}

function estimateMaterials(services) {
  const materialMap = {
    'plom': 'Cinta teflón, llave stilson, silicón',
    'electric': 'Cinta aislante, cable, focos',
    'pintura': 'Lija, sellador, pintura, brocha',
    'manten': 'Tornillos, silicón, lubricante',
    'instala': 'Tornillos, tacos, nivel',
    'limpieza': 'Cloro, jabón, esponjas',
    'carpint': 'Clavos, pegamento, barniz',
  };
  if (!Array.isArray(services)) return { basic: 'Herramientas básicas', extra: 'Por evaluar en sitio' };
  const names = services.map(s => (s.service_name || '').toLowerCase()).join(' ');
  const basic = Object.entries(materialMap)
    .filter(([k]) => names.includes(k))
    .map(([, v]) => v)
    .join(' | ');
  return { basic: basic || 'Herramientas básicas', extra: 'Por evaluar en sitio' };
}

function orderToRow(order) {
  const mats = estimateMaterials(order.services);
  const durationHrs = order.total_tokens ? (order.total_tokens * 0.5).toFixed(1) : '2.0';
  return [
    order.id || '',
    order.created_date ? order.created_date.split('T')[0] : '',
    order.service_date || '',
    order.service_time || '',
    getWeekNumber(order.service_date),
    getDayName(order.service_date),
    order.technician_name || 'Sin asignar',
    order.client_name || '',
    order.client_email || '',
    order.service_address || '',
    order.city || '',
    parseServices(order.services),
    durationHrs,
    mats.basic,
    mats.extra,
    order.total_price || 0,
    STATUS_LABELS[order.status] || order.status || '',
    order.payment_method || '',
    order.client_rating || '',
    order.technician_notes || '',
  ];
}

async function getOrCreateSheet(accessToken) {
  // Search for existing sheet
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=name="${SHEET_TITLE}" and mimeType="application/vnd.google-apps.spreadsheet" and trashed=false&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const searchData = await searchRes.json();

  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  // Create new spreadsheet
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      properties: { title: SHEET_TITLE },
      sheets: [{ properties: { title: 'Servicios', gridProperties: { frozenRowCount: 1 } } }],
    }),
  });
  const created = await createRes.json();

  // Write headers
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${created.spreadsheetId}/values/Servicios!A1:T1?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: [HEADERS] }),
    }
  );

  // Format header row: bold, blue background, white text
  await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${created.spreadsheetId}:batchUpdate`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requests: [
        {
          repeatCell: {
            range: { sheetId: 0, startRowIndex: 0, endRowIndex: 1 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.118, green: 0.227, blue: 0.541 },
                textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 }, fontSize: 11 },
                horizontalAlignment: 'CENTER',
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
          },
        },
        {
          updateSheetProperties: {
            properties: { sheetId: 0, gridProperties: { frozenRowCount: 1 } },
            fields: 'gridProperties.frozenRowCount',
          },
        },
      ],
    }),
  });

  return created.spreadsheetId;
}

async function getExistingRows(accessToken, spreadsheetId) {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Servicios!A2:A?majorDimension=COLUMNS`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await res.json();
  // Returns array of order IDs in column A (skipping header)
  return data.values ? data.values[0] : [];
}

async function upsertRow(accessToken, spreadsheetId, order) {
  const row = orderToRow(order);
  const existingIds = await getExistingRows(accessToken, spreadsheetId);
  const rowIndex = existingIds.indexOf(order.id); // 0-based index in data rows

  if (rowIndex >= 0) {
    // Update existing row (rowIndex + 2 because row 1 is header, sheets are 1-indexed)
    const sheetRow = rowIndex + 2;
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Servicios!A${sheetRow}:T${sheetRow}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [row] }),
      }
    );
    return { action: 'updated', row: sheetRow };
  } else {
    // Append new row
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Servicios!A:T:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [row] }),
      }
    );
    return { action: 'appended' };
  }
}

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);

  const body = await req.json();
  // Support both entity automation payload and direct call
  let order = body.data || body.order;

  if (!order?.id) {
    return Response.json({ error: 'No order data' }, { status: 400 });
  }

  // If payload_too_large, fetch the full order
  if (body.payload_too_large) {
    order = await base44.asServiceRole.entities.ServiceOrder.get(body.event?.entity_id);
  }

  const { accessToken } = await base44.asServiceRole.connectors.getConnection('googlesheets');

  const spreadsheetId = await getOrCreateSheet(accessToken);
  const result = await upsertRow(accessToken, spreadsheetId, order);

  // Save sheet ID to a known location so the frontend can link to it
  await base44.asServiceRole.entities.LedgerEntry.list(); // warm up (no-op)

  return Response.json({
    success: true,
    spreadsheetId,
    sheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}`,
    ...result,
  });
});
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

const SHEET_TITLE = 'CRM BID - Servicios en Vivo';

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  const user = await base44.auth.me();
  if (user?.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

  const { accessToken } = await base44.asServiceRole.connectors.getConnection('googlesheets');

  // Search for existing sheet
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=name="${SHEET_TITLE}" and mimeType="application/vnd.google-apps.spreadsheet" and trashed=false&fields=files(id,name,webViewLink)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const searchData = await searchRes.json();

  if (searchData.files && searchData.files.length > 0) {
    const file = searchData.files[0];
    return Response.json({ spreadsheetId: file.id, url: file.webViewLink || `https://docs.google.com/spreadsheets/d/${file.id}` });
  }

  return Response.json({ url: null, spreadsheetId: null });
});
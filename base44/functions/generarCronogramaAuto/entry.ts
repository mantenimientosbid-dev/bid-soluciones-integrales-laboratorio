import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { generarCronogramaAutoLogic } from '../../shared/cronogramaAuto.js';

// Genera automáticamente un CRONOGRAMA en estado BORRADOR cuando el cliente
// firma su cotización y agenda su día de inicio. Lógica en shared/cronogramaAuto.js
// (reusada por agendarInicioServicio). Reusa el documento CR- existente y las
// etapas del proyecto. Notifica al arquitecto + admin.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const result = await generarCronogramaAutoLogic(base44, body);
    const status = result?.status || (result?.error ? 400 : 200);
    return Response.json(result, { status });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});
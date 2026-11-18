import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json();
    const {
      inventory_item_id, material_id, material_name, sku,
      city_id, city_name, warehouse, unit,
      type, quantity, notes, ref_type, ref_id,
    } = body;

    if (!material_name || !type || quantity == null) {
      return Response.json({ error: 'material_name, type y quantity son requeridos' }, { status: 400 });
    }
    if (!['entrada', 'salida', 'ajuste'].includes(type)) {
      return Response.json({ error: 'type inválido (entrada|salida|ajuste)' }, { status: 400 });
    }

    const absQty = Math.abs(Number(quantity));
    const delta = type === 'salida' ? -absQty : type === 'entrada' ? absQty : Number(quantity);

    // Find or create the inventory item
    let invItem = null;
    if (inventory_item_id) {
      invItem = await base44.asServiceRole.entities.InventoryItem.get(inventory_item_id).catch(() => null);
    }
    if (!invItem && material_id) {
      const found = await base44.asServiceRole.entities.InventoryItem.filter(
        { material_id, city_name: city_name || '' },
        '-created_date', 1,
      );
      invItem = found[0] || null;
    }

    const today = new Date().toISOString().split('T')[0];

    if (!invItem) {
      invItem = await base44.asServiceRole.entities.InventoryItem.create({
        material_id, material_name, sku,
        city_id, city_name, warehouse: warehouse || '',
        unit: unit || '', quantity_on_hand: delta, min_stock: 0,
        last_updated: new Date().toISOString(),
      });
    } else {
      const newQty = (invItem.quantity_on_hand || 0) + delta;
      await base44.asServiceRole.entities.InventoryItem.update(invItem.id, {
        quantity_on_hand: newQty,
        last_updated: new Date().toISOString(),
      });
      invItem = { ...invItem, quantity_on_hand: newQty };
    }

    const movement = await base44.asServiceRole.entities.InventoryMovement.create({
      inventory_item_id: invItem.id,
      material_id, material_name,
      city_id, city_name, warehouse: warehouse || invItem.warehouse || '',
      unit: unit || invItem.unit || '',
      type, quantity: absQty,
      ref_type: ref_type || 'manual', ref_id: ref_id || null,
      date: today, notes,
    });

    return Response.json({ ok: true, inventory_item: invItem, movement });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
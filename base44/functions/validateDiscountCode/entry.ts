import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { code, order_amount } = await req.json();

    if (!code) {
      return Response.json({ valid: false, error: 'Código requerido' }, { status: 400 });
    }

    const codes = await base44.asServiceRole.entities.DiscountCode.filter({ code: code.toUpperCase().trim(), active: true });

    if (!codes || codes.length === 0) {
      return Response.json({ valid: false, error: 'Código inválido o inactivo' });
    }

    const discount = codes[0];

    // Check expiry
    if (discount.expiry_date && new Date(discount.expiry_date) < new Date()) {
      return Response.json({ valid: false, error: 'Este código ha expirado' });
    }

    // Check max uses
    if (discount.max_uses && discount.current_uses >= discount.max_uses) {
      return Response.json({ valid: false, error: 'Este código ya no está disponible' });
    }

    // Check min order amount
    if (discount.min_order_amount && order_amount < discount.min_order_amount) {
      return Response.json({
        valid: false,
        error: `Monto mínimo para este código: $${discount.min_order_amount.toLocaleString()} MXN`
      });
    }

    // Calculate discount amount
    let discount_amount = 0;
    if (discount.discount_type === 'percentage') {
      discount_amount = Math.round(order_amount * (discount.discount_value / 100));
    } else {
      discount_amount = Math.min(discount.discount_value, order_amount);
    }

    return Response.json({
      valid: true,
      discount_id: discount.id,
      discount_type: discount.discount_type,
      discount_value: discount.discount_value,
      discount_amount,
      description: discount.description || (discount.discount_type === 'percentage'
        ? `${discount.discount_value}% de descuento`
        : `$${discount.discount_value} MXN de descuento`)
    });

  } catch (error) {
    return Response.json({ valid: false, error: error.message }, { status: 500 });
  }
});
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { generateToken } from '../../shared/orderToken.ts';

// Thin wrapper around the shared atomic token generator. Kept as an endpoint
// so client surfaces (customer menu table orders, offline POS sync) can mint a
// token before creating an order. The counter logic itself lives in
// base44/shared/orderToken.ts and is shared with createOrder / managePOSTerminal.

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { vendor_id, order_source } = await req.json();

    if (!vendor_id || !order_source) {
      return Response.json({ error: 'Missing vendor_id or order_source' }, { status: 400 });
    }

    const result = await generateToken(base44, vendor_id, order_source);
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: (error as Error).message || 'Internal error' }, { status: 500 });
  }
});
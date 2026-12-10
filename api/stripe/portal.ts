import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  applyApiSecurityHeaders,
  assertSafeApiOrigin,
  checkRateLimit,
  mapSecurityErrorResponse,
  readBoundedJsonBody,
} from '../../lib/security.ts';
import {
  createBillingPortalSession,
  getStripeClient,
  resolveSafeAppOrigin,
  verifyFirebaseBearerToken,
} from '../../lib/stripe.ts';

interface VercelIncomingMessage extends IncomingMessage {
  body?: unknown;
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

export default async function handler(req: VercelIncomingMessage, res: ServerResponse) {
  applyApiSecurityHeaders(res);

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido.' });
    return;
  }

  try {
    assertSafeApiOrigin(req);
    checkRateLimit(req, 'stripe-portal', 20, 60_000);

    const stripe = getStripeClient();
    if (!stripe) {
      sendJson(res, 503, { configured: false, error: 'Stripe não configurado.' });
      return;
    }

    const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
    const body = await readBoundedJsonBody(req, 32_768);
    const origin = resolveSafeAppOrigin(req);
    const portal = await createBillingPortalSession({
      stripe,
      uid: verifiedUser.uid,
      customerId: typeof body.customerId === 'string' ? body.customerId.slice(0, 80) : undefined,
      origin,
    });
    sendJson(res, 200, portal);
  } catch (error: unknown) {
    const mapped = mapSecurityErrorResponse(res, error);
    sendJson(res, mapped.statusCode, { error: mapped.message });
  }
}

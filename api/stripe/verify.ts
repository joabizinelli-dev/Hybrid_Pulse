import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  applyApiSecurityHeaders,
  assertSafeApiOrigin,
  checkRateLimit,
  mapSecurityErrorResponse,
  readBoundedJsonBody,
} from '../../lib/security.ts';
import {
  getStripeClient,
  verifyCheckoutSessionForUser,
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
    checkRateLimit(req, 'stripe-verify', 20, 60_000);

    const stripe = getStripeClient();
    if (!stripe) {
      sendJson(res, 503, { configured: false, error: 'Stripe não configurado.' });
      return;
    }

    const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
    const body = await readBoundedJsonBody(req, 32_768);
    const sessionId = body.sessionId;
    if (!sessionId || typeof sessionId !== 'string' || sessionId.length > 160) {
      sendJson(res, 400, { error: 'sessionId obrigatório e válido.' });
      return;
    }

    const result = await verifyCheckoutSessionForUser({
      stripe,
      sessionId,
      uid: verifiedUser.uid,
    });
    sendJson(res, 200, result);
  } catch (error: unknown) {
    const mapped = mapSecurityErrorResponse(res, error);
    sendJson(res, mapped.statusCode, { error: mapped.message });
  }
}

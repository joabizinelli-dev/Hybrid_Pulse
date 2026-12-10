import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  applyApiSecurityHeaders,
  assertSafeApiOrigin,
  checkRateLimit,
  mapSecurityErrorResponse,
  readBoundedJsonBody,
} from '../lib/security.ts';
import {
  BillingCycle,
  createSubscriptionCheckoutSession,
  getStripeClient,
  PaidPlanTier,
  resolveSafeAppOrigin,
  verifyFirebaseBearerToken,
} from '../lib/stripe.ts';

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
    checkRateLimit(req, 'stripe-checkout', 20, 60_000);

    const stripe = getStripeClient();
    if (!stripe) {
      sendJson(res, 503, {
        configured: false,
        error:
          'Pagamento Stripe ainda não configurado neste ambiente (defina STRIPE_SECRET_KEY na Vercel).',
      });
      return;
    }

    const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
    const body = await readBoundedJsonBody(req, 32_768);
    const plan = body.plan;
    const billingCycle = body.billingCycle;

    if (
      plan !== 'athlete' &&
      plan !== 'trainer' &&
      plan !== 'pro' &&
      plan !== 'elite'
    ) {
      sendJson(res, 400, { error: 'Plano inválido para checkout.' });
      return;
    }
    if (billingCycle !== 'monthly' && billingCycle !== 'annual') {
      sendJson(res, 400, { error: 'Ciclo de cobrança inválido.' });
      return;
    }

    const origin = resolveSafeAppOrigin(req);
    const session = await createSubscriptionCheckoutSession({
      stripe,
      user: verifiedUser,
      plan: plan as PaidPlanTier,
      billingCycle: billingCycle as BillingCycle,
      origin,
    });

    sendJson(res, 200, { configured: true, ...session });
  } catch (error: unknown) {
    const mapped = mapSecurityErrorResponse(res, error);
    sendJson(res, mapped.statusCode, { error: mapped.message });
  }
}

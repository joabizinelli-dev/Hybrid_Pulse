import type { IncomingMessage, ServerResponse } from 'node:http';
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

async function readJsonBody(req: VercelIncomingMessage): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

export default async function handler(req: VercelIncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido.' });
    return;
  }

  try {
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
    const body = await readJsonBody(req);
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
    const message =
      error instanceof Error ? error.message : 'Erro ao iniciar checkout Stripe.';
    const status = message.startsWith('UNAUTHORIZED:') ? 401 : 500;
    sendJson(res, status, { error: message });
  }
}

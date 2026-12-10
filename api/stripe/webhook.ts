import type { IncomingMessage, ServerResponse } from 'node:http';
import { getStripeClient } from '../../lib/stripe.ts';

function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

async function readRawBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido.' });
    return;
  }

  const stripe = getStripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!stripe || !webhookSecret) {
    sendJson(res, 503, { error: 'Stripe Webhook não configurado.' });
    return;
  }

  const sig = req.headers['stripe-signature'];
  if (!sig || typeof sig !== 'string') {
    sendJson(res, 400, { error: 'Cabeçalho stripe-signature ausente.' });
    return;
  }

  try {
    const rawBody = await readRawBody(req);
    const event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
    console.log('Vercel Stripe Webhook verified:', event.type, event.id);
    sendJson(res, 200, { received: true, type: event.type });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Assinatura inválida.';
    sendJson(res, 400, { error: msg });
  }
}

import type { IncomingMessage, ServerResponse } from 'node:http';
import { applyApiSecurityHeaders, mapSecurityErrorResponse } from '../../lib/security.ts';
import { getStripeClient } from '../../lib/stripe.ts';

const MAX_WEBHOOK_BYTES = 128 * 1024;

function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

async function readBoundedRawBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
    totalBytes += buf.length;
    if (totalBytes > MAX_WEBHOOK_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE: Payload do webhook excede 128 KB.');
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  applyApiSecurityHeaders(res);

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
    const rawBody = await readBoundedRawBody(req);
    const event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
    console.log('Vercel Stripe Webhook verified:', event.type, event.id);
    sendJson(res, 200, { received: true, type: event.type });
  } catch (err: unknown) {
    const mapped = mapSecurityErrorResponse(res, err);
    if (mapped.statusCode === 413) {
      sendJson(res, 413, { error: mapped.message });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Assinatura inválida.';
    sendJson(res, 400, { error: msg });
  }
}

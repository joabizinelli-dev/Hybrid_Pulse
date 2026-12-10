import type { IncomingMessage, ServerResponse } from 'node:http';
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
      sendJson(res, 503, { configured: false, error: 'Stripe não configurado.' });
      return;
    }

    const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
    const body = await readJsonBody(req);
    const sessionId = body.sessionId;
    if (!sessionId || typeof sessionId !== 'string') {
      sendJson(res, 400, { error: 'sessionId obrigatório.' });
      return;
    }

    const result = await verifyCheckoutSessionForUser({
      stripe,
      sessionId,
      uid: verifiedUser.uid,
    });
    sendJson(res, 200, result);
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Erro ao verificar assinatura Stripe.';
    const status = message.startsWith('UNAUTHORIZED:')
      ? 401
      : message.startsWith('FORBIDDEN:')
        ? 403
        : message.startsWith('BAD_REQUEST:')
          ? 400
          : 500;
    sendJson(res, status, { error: message });
  }
}

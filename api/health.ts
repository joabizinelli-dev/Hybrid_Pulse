import type { IncomingMessage, ServerResponse } from 'node:http';
import { applyApiSecurityHeaders } from '../lib/security.ts';

export default function handler(_req: IncomingMessage, res: ServerResponse) {
  applyApiSecurityHeaders(res);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ ok: true }));
}

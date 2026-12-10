import type { IncomingMessage, ServerResponse } from 'node:http';
import { ThinkingLevel, Type } from '@google/genai';
import {
  formatGeminiErrorMessage,
  generateContentWithFallback,
} from '../lib/gemini.ts';
import {
  applyApiSecurityHeaders,
  assertSafeApiOrigin,
  checkRateLimit,
  clampNumber,
  mapSecurityErrorResponse,
  readBoundedJsonBody,
  sanitizePlainText,
  verifyOptionalFirebaseBearerToken,
} from '../lib/security.ts';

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
    checkRateLimit(req, 'ai-nutrition', 15, 60_000);
    await verifyOptionalFirebaseBearerToken(req.headers.authorization);

    const body = await readBoundedJsonBody(req, 65_536);
    const safeStudentName = sanitizePlainText(body.studentName, 60, 'o atleta');
    const safeGoal = sanitizePlainText(body.goal, 80, 'Hipertrofia e Performance');
    const safeCalories = Math.round(clampNumber(body.calories, 1000, 6500, 2400));
    const safeProtein = Math.round(clampNumber(body.protein, 40, 400, 170));
    const safeCarbs = Math.round(clampNumber(body.carbs, 40, 800, 260));
    const safeFat = Math.round(clampNumber(body.fat, 20, 250, 70));
    const safePreference = sanitizePlainText(
      body.preference,
      160,
      'Alimentação brasileira acessível e prática'
    );

    const prompt = `Crie um guia educativo alimentar de 1 dia (4 refeições práticas no Brasil) para orientar ${safeStudentName}.
Deixe claro em linguagem educativa (sem substituir prescrição clínica de nutricionista).
Objetivo: ${safeGoal}
Meta diária estimada: ${safeCalories} kcal | Proteína: ${safeProtein}g | Carboidratos: ${safeCarbs}g | Gorduras: ${safeFat}g.
Preferências ou observações: ${safePreference}.
Inclua uma dica educativa curta sobre o porquê da escolha nutricional em cada refeição.`;

    const response = await generateContentWithFallback({
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: 'Resumo educativo curto da estratégia nutricional do dia.',
            },
            hydrationTip: {
              type: Type.STRING,
              description: 'Meta prática de hidratação diária em litros e eletrólitos.',
            },
            meals: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  timing: { type: Type.STRING },
                  foods: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  whyItWorks: { type: Type.STRING },
                  approxKcal: { type: Type.NUMBER },
                },
              },
            },
          },
        },
      },
    });

    const raw = (response.text ?? '{}').trim();
    const parsed = JSON.parse(raw);
    sendJson(res, 200, parsed);
  } catch (error: unknown) {
    const mapped = mapSecurityErrorResponse(res, error);
    if (mapped.statusCode !== 500) {
      sendJson(res, mapped.statusCode, { error: mapped.message });
      return;
    }
    const message = formatGeminiErrorMessage(error);
    console.error('Vercel Nutrition API Error:', message);
    sendJson(res, 500, { error: message });
  }
}

import type { IncomingMessage, ServerResponse } from 'node:http';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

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
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      sendJson(res, 500, { error: 'GEMINI_API_KEY não configurada nas variáveis de ambiente da Vercel.' });
      return;
    }

    const body = await readJsonBody(req);
    const studentName = body.studentName as string | undefined;
    const goal = body.goal as string | undefined;
    const calories = body.calories as number | undefined;
    const protein = body.protein as number | undefined;
    const carbs = body.carbs as number | undefined;
    const fat = body.fat as number | undefined;
    const preference = body.preference as string | undefined;

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const prompt = `Crie um guia educativo alimentar de 1 dia (4 refeições práticas no Brasil) para o Personal Trainer orientar o aluno ${studentName || 'em acompanhamento'}.
Deixe claro em linguagem educativa (sem substituir prescrição clínica de nutricionista).
Objetivo: ${goal || 'Hipertrofia e Performance'}
Meta diária estimada: ${calories || 2400} kcal | Proteína: ${protein || 170}g | Carboidratos: ${carbs || 260}g | Gorduras: ${fat || 70}g.
Preferências ou observações: ${preference || 'Alimentação brasileira acessível e prática'}.
Inclua uma dica educativa curta sobre o porquê da escolha nutricional em cada refeição.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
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
    const message = error instanceof Error ? error.message : 'Erro ao gerar guia alimentar.';
    console.error('Vercel Nutrition API Error:', message);
    sendJson(res, 500, { error: message });
  }
}

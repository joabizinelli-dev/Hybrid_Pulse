import 'dotenv/config';
import express, { Request, Response } from 'express';
import http from 'node:http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  BillingCycle,
  createBillingPortalSession,
  createSubscriptionCheckoutSession,
  getStripeClient,
  isStripeConfigured,
  PaidPlanTier,
  resolveSafeAppOrigin,
  verifyCheckoutSessionForUser,
  verifyFirebaseBearerToken,
} from './lib/stripe.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não configurada no ambiente do servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface ChatMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

interface UserContextInput {
  name?: string;
  trainerName?: string;
  trainerSpecialty?: string;
  plan?: string;
  goal?: string;
  level?: string;
  restrictions?: string;
  streakDays?: number;
  recentLoads?: Array<{
    exercise: string;
    weightKg: number;
    reps: number;
    date: string;
  }>;
  recentRuns?: Array<{
    type: string;
    distanceKm: number;
    durationMin: number;
    pace: string;
    date: string;
  }>;
  prescribedWorkouts?: string[];
  nutritionTargets?: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  };
}

function mapAuthOrStripeErrorStatus(message: string): number {
  if (message.startsWith('UNAUTHORIZED:')) return 401;
  if (message.startsWith('FORBIDDEN:')) return 403;
  if (message.startsWith('NOT_FOUND:')) return 404;
  if (message.startsWith('BAD_REQUEST:')) return 400;
  return 500;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', true);

  // Stripe Webhook must read raw Buffer before express.json()
  app.post(
    '/api/stripe/webhook',
    express.raw({ type: 'application/json' }),
    (req: Request, res: Response) => {
      const stripe = getStripeClient();
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
      if (!stripe || !webhookSecret) {
        res.status(503).json({ error: 'Stripe Webhook não configurado.' });
        return;
      }

      const sig = req.headers['stripe-signature'];
      if (!sig || typeof sig !== 'string') {
        res.status(400).json({ error: 'Cabeçalho stripe-signature ausente.' });
        return;
      }

      try {
        const event = stripe.webhooks.constructEvent(
          req.body as Buffer,
          sig,
          webhookSecret
        );
        console.log('Stripe Webhook verified:', event.type, event.id);
        res.json({ received: true, type: event.type });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Assinatura inválida.';
        res.status(400).json({ error: msg });
      }
    }
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/stripe/status', (_req: Request, res: Response) => {
    res.json({ configured: isStripeConfigured() });
  });

  app.post('/api/checkout', async (req: Request, res: Response) => {
    try {
      const stripe = getStripeClient();
      if (!stripe) {
        res.status(503).json({
          configured: false,
          error:
            'Pagamento Stripe ainda não configurado neste ambiente (defina STRIPE_SECRET_KEY nos Secrets/Vercel).',
        });
        return;
      }

      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      const { plan, billingCycle } = req.body as {
        plan?: string;
        billingCycle?: string;
      };

      if (
        plan !== 'athlete' &&
        plan !== 'trainer' &&
        plan !== 'pro' &&
        plan !== 'elite'
      ) {
        res.status(400).json({ error: 'Plano inválido para checkout.' });
        return;
      }
      if (billingCycle !== 'monthly' && billingCycle !== 'annual') {
        res.status(400).json({ error: 'Ciclo de cobrança inválido.' });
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

      res.json({ configured: true, ...session });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Erro ao iniciar checkout Stripe.';
      res.status(mapAuthOrStripeErrorStatus(message)).json({ error: message });
    }
  });

  app.post('/api/stripe/verify', async (req: Request, res: Response) => {
    try {
      const stripe = getStripeClient();
      if (!stripe) {
        res.status(503).json({ configured: false, error: 'Stripe não configurado.' });
        return;
      }

      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      const { sessionId } = req.body as { sessionId?: string };
      if (!sessionId || typeof sessionId !== 'string') {
        res.status(400).json({ error: 'sessionId obrigatório.' });
        return;
      }

      const result = await verifyCheckoutSessionForUser({
        stripe,
        sessionId,
        uid: verifiedUser.uid,
      });
      res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Erro ao verificar assinatura Stripe.';
      res.status(mapAuthOrStripeErrorStatus(message)).json({ error: message });
    }
  });

  app.post('/api/stripe/portal', async (req: Request, res: Response) => {
    try {
      const stripe = getStripeClient();
      if (!stripe) {
        res.status(503).json({ configured: false, error: 'Stripe não configurado.' });
        return;
      }

      const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
      const { customerId } = req.body as { customerId?: string };
      const origin = resolveSafeAppOrigin(req);
      const portal = await createBillingPortalSession({
        stripe,
        uid: verifiedUser.uid,
        customerId: typeof customerId === 'string' ? customerId : undefined,
        origin,
      });

      res.json(portal);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Erro ao abrir portal Stripe.';
      res.status(mapAuthOrStripeErrorStatus(message)).json({ error: message });
    }
  });

  app.post('/api/coach', async (req: Request, res: Response) => {
    try {
      const { messages, userContext } = req.body as {
        messages?: ChatMessageInput[];
        userContext?: UserContextInput;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Envie pelo menos uma mensagem para o Copiloto IA.' });
        return;
      }

      const lastMessage = messages[messages.length - 1];
      if (!lastMessage?.content || typeof lastMessage.content !== 'string') {
        res.status(400).json({ error: 'Mensagem inválida.' });
        return;
      }

      const ai = getAiClient();

      const recentLoadsSummary =
        userContext?.recentLoads && userContext.recentLoads.length > 0
          ? userContext.recentLoads
              .slice(0, 8)
              .map((l) => `${l.exercise}: ${l.weightKg}kg x ${l.reps} reps (${l.date})`)
              .join('; ')
          : 'Nenhum registro recente para este aluno';

      const recentRunsSummary =
        userContext?.recentRuns && userContext.recentRuns.length > 0
          ? userContext.recentRuns
              .slice(0, 6)
              .map((r) => `${r.type}: ${r.distanceKm}km em ${r.durationMin}min (pace ${r.pace}/km em ${r.date})`)
              .join('; ')
          : 'Nenhuma corrida registrada para este aluno';

      const prescribedSummary =
        userContext?.prescribedWorkouts && userContext.prescribedWorkouts.length > 0
          ? userContext.prescribedWorkouts.join(' | ')
          : 'Nenhuma ficha ativa vinculada ainda';

      const nutritionSummary = userContext?.nutritionTargets
        ? `${userContext.nutritionTargets.calories} kcal/dia (P: ${userContext.nutritionTargets.protein}g, C: ${userContext.nutritionTargets.carbs}g, G: ${userContext.nutritionTargets.fat}g)`
        : 'Não calculada';

      const systemInstruction = `Você é o Copiloto Técnico de IA para Personal Trainers na plataforma Hybrid Pulse (iOS, Android e Desktop).
Seu interlocutor é um Personal Trainer / Profissional de Educação Física gerenciando alunos de força, hipertrofia, condicionamento híbrido e corrida.
Responda sempre em português do Brasil, de forma técnica, objetiva, acionável e pronta para prescrição ou envio ao aluno.
Diretrizes:
- Estruture a resposta de forma clara (séries, repetições, RPE/RIR, pausas, progressão de carga, zonas de pace ou adaptações biomecânicas).
- Considere o contexto do Personal Trainer e do Aluno ativo selecionado:
  • Personal Trainer: ${userContext?.trainerName || 'Treinador'} (${userContext?.trainerSpecialty || 'Treinamento Híbrido'})
  • Aluno em foco: ${userContext?.name || 'Aluno'} (Nível: ${userContext?.level || 'Intermediário'})
  • Objetivo do aluno: ${userContext?.goal || 'Performance Híbrida'}
  • Restrições / Observações clínicas: ${userContext?.restrictions || 'Sem restrições registradas'}
  • Sequência do aluno: ${userContext?.streakDays ?? 0} dias
  • Fichas prescritas atuais: ${prescribedSummary}
  • Cargas recentes do aluno: ${recentLoadsSummary}
  • Corridas recentes do aluno: ${recentRunsSummary}
  • Referência nutricional estimada: ${nutritionSummary}
- Quando houver dor ou restrição articular, sugira substituições seguras de movimento mantendo o estímulo desejado e recomende avaliação clínica quando necessário.
- Mantenha tom profissional de colega técnico (fisiologia, biomecânica e periodização aplicada).`;

      const historyContents = messages.slice(-10).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content.slice(0, 2000) }],
      }));

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: historyContents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const reply = response.text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'O Copiloto IA não retornou uma resposta.' });
        return;
      }

      res.json({ reply });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Erro interno ao consultar o Copiloto IA.';
      console.error('Coach API Error:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/nutrition-plan', async (req: Request, res: Response) => {
    try {
      const { studentName, goal, calories, protein, carbs, fat, preference } = req.body as {
        studentName?: string;
        goal?: string;
        calories?: number;
        protein?: number;
        carbs?: number;
        fat?: number;
        preference?: string;
      };

      const ai = getAiClient();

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
      res.json(parsed);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Erro ao gerar guia alimentar.';
      console.error('Nutrition API Error:', message);
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Hybrid Pulse server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

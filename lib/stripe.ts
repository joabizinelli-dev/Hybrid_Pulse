import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage } from 'node:http';
import Stripe from 'stripe';

export type PaidPlanTier = 'athlete' | 'trainer' | 'pro' | 'elite';
export type BillingCycle = 'monthly' | 'annual';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
}

let cachedFirebaseApiKey: string | null = null;

function getFirebaseWebApiKey(): string {
  if (cachedFirebaseApiKey) return cachedFirebaseApiKey;
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(cfgPath, 'utf8');
  const parsed = JSON.parse(raw) as { apiKey?: string };
  if (!parsed.apiKey) {
    throw new Error('Firebase apiKey ausente em firebase-applet-config.json.');
  }
  cachedFirebaseApiKey = parsed.apiKey;
  return cachedFirebaseApiKey;
}

export function getStripeClient(): Stripe | null {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) return null;
  return new Stripe(secretKey);
}

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export async function verifyFirebaseBearerToken(
  authHeader: string | undefined
): Promise<VerifiedFirebaseUser> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('UNAUTHORIZED: Token de autenticação ausente.');
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) {
    throw new Error('UNAUTHORIZED: Token inválido.');
  }

  const apiKey = getFirebaseWebApiKey();
  const lookupUrl = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`;
  const resp = await fetch(lookupUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });

  if (!resp.ok) {
    throw new Error('UNAUTHORIZED: Sessão Firebase expirada ou inválida.');
  }

  const data = (await resp.json()) as {
    users?: Array<{
      localId?: string;
      email?: string;
      emailVerified?: boolean;
    }>;
  };
  const user = data.users?.[0];
  if (!user?.localId || !user.emailVerified) {
    throw new Error('UNAUTHORIZED: Conta Google verificada é obrigatória.');
  }

  return {
    uid: user.localId,
    email: user.email || '',
  };
}

export function resolveSafeAppOrigin(req: IncomingMessage): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    try {
      return new URL(envUrl).origin;
    } catch {
      // fall through
    }
  }

  const forwardedHost = req.headers['x-forwarded-host'];
  const hostHeader = Array.isArray(forwardedHost)
    ? forwardedHost[0]
    : forwardedHost || req.headers.host;

  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto = Array.isArray(forwardedProto)
    ? forwardedProto[0]
    : forwardedProto || (hostHeader?.includes('localhost') ? 'http' : 'https');

  if (hostHeader && /^[a-zA-Z0-9.:-]+$/.test(hostHeader)) {
    const safeProto = proto === 'http' ? 'http' : 'https';
    return `${safeProto}://${hostHeader}`;
  }

  return 'http://localhost:3000';
}

const PLAN_CATALOG: Record<
  PaidPlanTier,
  Record<
    BillingCycle,
    {
      name: string;
      description: string;
      unitAmountCents: number;
      interval: 'month' | 'year';
      envPriceKey: string;
    }
  >
> = {
  athlete: {
    monthly: {
      name: 'Hybrid Pulse — Pessoas Normais (Mensal)',
      description: 'Treinos, histórico de cargas (1RM), corrida com zonas de pace, Personal IA e guia alimentar.',
      unitAmountCents: 2990,
      interval: 'month',
      envPriceKey: 'STRIPE_PRICE_ATHLETE_MONTHLY',
    },
    annual: {
      name: 'Hybrid Pulse — Pessoas Normais (Anual)',
      description: 'Economia de 23% · Plano completo para treino individual de força e corrida.',
      unitAmountCents: 27480,
      interval: 'year',
      envPriceKey: 'STRIPE_PRICE_ATHLETE_ANNUAL',
    },
  },
  trainer: {
    monthly: {
      name: 'Hybrid Pulse — Personal Trainer (Mensal)',
      description: 'Gestão de alunos, fichas A/B/C, envio no WhatsApp e Copiloto IA por aluno.',
      unitAmountCents: 6990,
      interval: 'month',
      envPriceKey: 'STRIPE_PRICE_TRAINER_MONTHLY',
    },
    annual: {
      name: 'Hybrid Pulse — Personal Trainer (Anual)',
      description: 'Economia de 24% · Plataforma completa de consultoria híbrida para Personal Trainers.',
      unitAmountCents: 63480,
      interval: 'year',
      envPriceKey: 'STRIPE_PRICE_TRAINER_ANNUAL',
    },
  },
  pro: {
    monthly: {
      name: 'Hybrid Pulse Pro (Mensal)',
      description: 'Personal Trainer de IA ilimitado, projeção 1RM e cardápios educativos.',
      unitAmountCents: 3990,
      interval: 'month',
      envPriceKey: 'STRIPE_PRICE_PRO_MONTHLY',
    },
    annual: {
      name: 'Hybrid Pulse Pro (Anual)',
      description: 'Economia de 25% · Personal Trainer de IA ilimitado e projeção 1RM.',
      unitAmountCents: 35880,
      interval: 'year',
      envPriceKey: 'STRIPE_PRICE_PRO_ANNUAL',
    },
  },
  elite: {
    monthly: {
      name: 'Hybrid Pulse Elite Black (Mensal)',
      description: 'Tudo do Pro + periodização híbrida e acesso antecipado Beta Relógios.',
      unitAmountCents: 6990,
      interval: 'month',
      envPriceKey: 'STRIPE_PRICE_ELITE_MONTHLY',
    },
    annual: {
      name: 'Hybrid Pulse Elite Black (Anual)',
      description: 'Economia de 25% · Experiência completa de atleta híbrido.',
      unitAmountCents: 63480,
      interval: 'year',
      envPriceKey: 'STRIPE_PRICE_ELITE_ANNUAL',
    },
  },
};

export async function createSubscriptionCheckoutSession(params: {
  stripe: Stripe;
  user: VerifiedFirebaseUser;
  plan: PaidPlanTier;
  billingCycle: BillingCycle;
  origin: string;
}) {
  const { stripe, user, plan, billingCycle, origin } = params;
  const spec = PLAN_CATALOG[plan][billingCycle];
  const configuredPriceId = process.env[spec.envPriceKey]?.trim();

  const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = configuredPriceId
    ? { price: configuredPriceId, quantity: 1 }
    : {
        price_data: {
          currency: 'brl',
          product_data: {
            name: spec.name,
            description: spec.description,
          },
          unit_amount: spec.unitAmountCents,
          recurring: {
            interval: spec.interval,
          },
        },
        quantity: 1,
      };

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    client_reference_id: user.uid,
    customer_email: user.email || undefined,
    line_items: [lineItem],
    allow_promotion_codes: true,
    metadata: {
      uid: user.uid,
      plan,
      billingCycle,
    },
    subscription_data: {
      metadata: {
        uid: user.uid,
        plan,
        billingCycle,
      },
    },
    success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/?checkout=cancelled`,
  });

  return {
    url: session.url,
    sessionId: session.id,
  };
}

export async function verifyCheckoutSessionForUser(params: {
  stripe: Stripe;
  sessionId: string;
  uid: string;
}) {
  const { stripe, sessionId, uid } = params;
  if (!/^cs_(test|live)_[a-zA-Z0-9]+$/.test(sessionId)) {
    throw new Error('BAD_REQUEST: ID de sessão Stripe inválido.');
  }

  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ['subscription'],
  });

  if (session.client_reference_id !== uid && session.metadata?.uid !== uid) {
    throw new Error('FORBIDDEN: Esta sessão de pagamento pertence a outra conta.');
  }

  const isPaid =
    session.payment_status === 'paid' || session.status === 'complete';
  if (!isPaid) {
    return {
      verified: false,
      status: session.payment_status || session.status || 'unpaid',
    };
  }

  const rawPlan = session.metadata?.plan;
  const plan: PaidPlanTier =
    rawPlan === 'trainer'
      ? 'trainer'
      : rawPlan === 'athlete'
        ? 'athlete'
        : rawPlan === 'elite'
          ? 'elite'
          : 'pro';

  const subscriptionObj =
    typeof session.subscription === 'object' && session.subscription !== null
      ? session.subscription
      : null;
  const subscriptionId =
    typeof session.subscription === 'string'
      ? session.subscription
      : subscriptionObj?.id || '';
  const customerId =
    typeof session.customer === 'string'
      ? session.customer
      : session.customer?.id || '';

  // Tag Stripe customer metadata with uid for verified billing portal lookups
  if (customerId) {
    await stripe.customers
      .update(customerId, { metadata: { uid } })
      .catch(() => undefined);
  }

  return {
    verified: true,
    plan,
    customerId,
    subscriptionId,
    status: subscriptionObj?.status || 'active',
  };
}

export async function createBillingPortalSession(params: {
  stripe: Stripe;
  uid: string;
  customerId?: string;
  origin: string;
}) {
  const { stripe, uid, customerId, origin } = params;
  let verifiedCustomerId = '';

  if (customerId && /^cus_[a-zA-Z0-9]+$/.test(customerId)) {
    const cust = await stripe.customers.retrieve(customerId);
    if (!cust.deleted && cust.metadata?.uid === uid) {
      verifiedCustomerId = cust.id;
    }
  }

  if (!verifiedCustomerId) {
    const search = await stripe.customers.search({
      query: `metadata['uid']:'${uid.replace(/[^a-zA-Z0-9_-]/g, '')}'`,
      limit: 1,
    });
    verifiedCustomerId = search.data[0]?.id || '';
  }

  if (!verifiedCustomerId) {
    throw new Error('NOT_FOUND: Nenhuma assinatura Stripe ativa encontrada para esta conta.');
  }

  const portal = await stripe.billingPortal.sessions.create({
    customer: verifiedCustomerId,
    return_url: `${origin}/`,
  });

  return { url: portal.url };
}

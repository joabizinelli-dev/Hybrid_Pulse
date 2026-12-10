import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Check,
  CreditCard,
  ExternalLink,
  Loader2,
  LogIn,
  ShieldCheck,
  User,
  X,
  Zap,
} from 'lucide-react';
import { PlanTier, UserProfile } from '../types';

interface PlansModalProps {
  isOpen: boolean;
  profile: UserProfile;
  isCloudAuthenticated: boolean;
  getIdToken: () => Promise<string | null>;
  onGoogleLogin: () => Promise<void>;
  onSelectLocalPreviewPlan: (plan: PlanTier) => void;
  onClose: () => void;
}

type TwoPlanId = 'athlete' | 'trainer';

export const PlansModal: React.FC<PlansModalProps> = ({
  isOpen,
  profile,
  isCloudAuthenticated,
  getIdToken,
  onGoogleLogin,
  onSelectLocalPreviewPlan,
  onClose,
}) => {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');
  const [stripeConfigured, setStripeConfigured] = useState<boolean | null>(null);
  const [loadingPlan, setLoadingPlan] = useState<TwoPlanId | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCheckoutError(null);
    let active = true;
    fetch('/api/stripe/status')
      .then((r) => r.json())
      .then((data: { configured?: boolean }) => {
        if (active) setStripeConfigured(Boolean(data?.configured));
      })
      .catch(() => {
        if (active) setStripeConfigured(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const normalizedCurrent: TwoPlanId =
    profile.plan === 'athlete' || profile.plan === 'free' ? 'athlete' : 'trainer';

  const plans: Array<{
    id: TwoPlanId;
    audience: string;
    name: string;
    tagline: string;
    monthlyPrice: number;
    annualMonthlyPrice: number;
    annualTotalPrice: number;
    highlight?: boolean;
    icon: React.FC<{ className?: string }>;
    features: string[];
  }> = [
    {
      id: 'athlete',
      audience: 'Uso Individual · Para treinar',
      name: 'Pessoas Normais',
      tagline:
        'Para quem treina musculação e corrida por conta própria e quer acompanhar cargas, pace e evolução.',
      monthlyPrice: 29.9,
      annualMonthlyPrice: 22.9,
      annualTotalPrice: 274.8,
      icon: User,
      features: [
        'Biblioteca completa de exercícios e criação personalizada',
        'Histórico de cargas com estimativa de 1RM e evolução em 12 semanas',
        'Registro de corridas, zonas de pace (Z1–Z5) e meta semanal',
        'Personal Trainer de IA 24h e guia alimentar educativo',
        'Desafios de constância, feed e chat da comunidade na nuvem',
      ],
    },
    {
      id: 'trainer',
      audience: 'Profissional · Consultoria',
      name: 'Personal Trainer',
      tagline:
        'Para Personal Trainers e assessorias gerenciarem carteira de alunos, fichas e entregas no WhatsApp.',
      monthlyPrice: 69.9,
      annualMonthlyPrice: 52.9,
      annualTotalPrice: 634.8,
      highlight: true,
      icon: Briefcase,
      features: [
        'Todos os recursos do plano Pessoas Normais inclusos',
        'Carteira de alunos com status, metas, restrições clínicas e check-in',
        'Montagem de fichas A/B/C com musculação + prescrição de corrida',
        'Envio formatado em 1 clique para o WhatsApp do aluno',
        'Cargas, 1RM, corrida e Copiloto IA separados por aluno + CREF',
      ],
    },
  ];

  const formatPrice = (val: number) => `R$ ${val.toFixed(2).replace('.', ',')}`;

  const assertSafeStripeRedirectUrl = (rawUrl: string) => {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new Error('URL de redirecionamento inválida.');
    }
    const host = parsed.hostname.toLowerCase();
    const isStripeDomain =
      host === 'checkout.stripe.com' ||
      host === 'billing.stripe.com' ||
      host.endsWith('.stripe.com');
    if (parsed.protocol !== 'https:' || !isStripeDomain) {
      throw new Error('Destino de pagamento não autorizado.');
    }
  };

  const handleStripeCheckout = async (planId: TwoPlanId) => {
    setCheckoutError(null);
    if (!isCloudAuthenticated) {
      setCheckoutError(
        'Entre com sua conta Google acima para vincular a assinatura recorrente à sua conta na nuvem.'
      );
      return;
    }

    setLoadingPlan(planId);
    try {
      const token = await getIdToken();
      if (!token) {
        throw new Error('Sessão expirada. Faça login com Google novamente.');
      }

      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          plan: planId,
          billingCycle,
        }),
      });

      const data = (await response.json()) as {
        url?: string;
        configured?: boolean;
        error?: string;
      };

      if (!response.ok || !data.url) {
        if (data.configured === false) {
          setStripeConfigured(false);
        }
        throw new Error(data.error || 'Não foi possível iniciar o checkout Stripe.');
      }

      assertSafeStripeRedirectUrl(data.url);
      window.location.assign(data.url);
    } catch (err: unknown) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Erro ao conectar com o Stripe.'
      );
    } finally {
      setLoadingPlan(null);
    }
  };

  const handleOpenBillingPortal = async () => {
    setCheckoutError(null);
    setPortalLoading(true);
    try {
      const token = await getIdToken();
      if (!token) {
        throw new Error('Faça login com Google para gerenciar sua assinatura.');
      }

      const response = await fetch('/api/stripe/portal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          customerId: profile.stripeCustomerId,
        }),
      });

      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        throw new Error(data.error || 'Não foi possível abrir o portal de cobrança.');
      }
      assertSafeStripeRedirectUrl(data.url);
      window.location.assign(data.url);
    } catch (err: unknown) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Erro ao abrir portal Stripe.'
      );
    } finally {
      setPortalLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plans-modal-title"
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white/90 dark:bg-[#132026]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#1E333D]">
          <div>
            <p className="text-xs font-medium text-[#06B6D4]">
              Assinaturas Hybrid Pulse · Dois formatos sob medida
            </p>
            <h2
              id="plans-modal-title"
              className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white"
            >
              Escolha seu plano: Pessoas Normais ou Personal Trainer
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4A626D] hover:text-slate-900 dark:text-[#8FA3AD] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#0A0F12] transition-colors"
            aria-label="Fechar janela de planos"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {!isCloudAuthenticated && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs space-y-0.5">
                <p className="font-semibold text-slate-900 dark:text-white">
                  Conecte sua conta Google para assinar pelo Stripe
                </p>
                <p className="text-[#4A626D] dark:text-[#8FA3AD]">
                  Sua assinatura fica vinculada ao seu perfil na nuvem para acessar no iOS, Android e Desktop.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onGoogleLogin()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>Entrar com Google</span>
              </button>
            </div>
          )}

          {isCloudAuthenticated && profile.stripeCustomerId && (
            <div className="p-4 rounded-2xl bg-[#06B6D4]/10 border border-[#06B6D4]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs">
                <p className="font-semibold text-[#0891B2] dark:text-[#06B6D4]">
                  Assinatura Stripe {profile.subscriptionStatus || 'ativa'}
                </p>
                <p className="text-[#4A626D] dark:text-[#8FA3AD]">
                  Altere cartão, baixe faturas ou alterne seu plano no portal seguro do Stripe.
                </p>
              </div>
              <button
                type="button"
                disabled={portalLoading}
                onClick={() => void handleOpenBillingPortal()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                {portalLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Gerenciar no Stripe</span>
              </button>
            </div>
          )}

          {stripeConfigured === false && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              <strong>Estrutura de pagamento pré-pronta:</strong> assim que a chave{' '}
              <code className="font-mono">STRIPE_SECRET_KEY</code> for configurada no servidor, o checkout real em Reais (BRL) será aberto. Enquanto isso, você pode alternar entre os modos <strong>Pessoas Normais</strong> e <strong>Personal Trainer</strong> sem cobrança.
            </div>
          )}

          {checkoutError && (
            <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400">
              {checkoutError}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#1E333D]">
            <p className="text-sm text-[#4A626D] dark:text-[#8FA3AD] max-w-xl">
              Selecione o plano certo para sua rotina: treino individual para quem busca resultados próprios ou workspace completo para Personal Trainers.
            </p>

            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0A0F12] border border-slate-200 dark:border-[#1E333D] self-start shrink-0">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  billingCycle === 'monthly'
                    ? 'bg-white dark:bg-[#132026] text-slate-900 dark:text-white border border-[#06B6D4]/70 shadow-sm'
                    : 'text-[#4A626D] dark:text-[#8FA3AD] border border-transparent'
                }`}
              >
                Mensal
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  billingCycle === 'annual'
                    ? 'bg-white dark:bg-[#132026] text-slate-900 dark:text-white border border-[#06B6D4]/70 shadow-sm'
                    : 'text-[#4A626D] dark:text-[#8FA3AD] border border-transparent'
                }`}
              >
                Anual (-24%)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {plans.map((plan) => {
              const Icon = plan.icon;
              const price =
                billingCycle === 'annual' ? plan.annualMonthlyPrice : plan.monthlyPrice;
              const isCurrent = normalizedCurrent === plan.id;
              const isBusy = loadingPlan === plan.id;

              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between p-6 rounded-2xl border transition-colors ${
                    plan.highlight
                      ? 'bg-slate-50 dark:bg-[#0A0F12] border-[#06B6D4]'
                      : 'bg-white dark:bg-[#0A0F12] border-slate-200 dark:border-[#1E333D]'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#06B6D4] inline-flex items-center gap-1.5">
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{plan.audience}</span>
                      </span>
                      {isCurrent && (
                        <span className="text-xs font-semibold text-[#00A854] dark:text-[#00E676] whitespace-nowrap">
                          Plano ativo
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                        {plan.name}
                      </h3>
                      <p className="text-xs text-[#4A626D] dark:text-[#8FA3AD] leading-relaxed mt-1">
                        {plan.tagline}
                      </p>
                    </div>

                    <div className="pt-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono-tabular text-3xl font-bold text-slate-900 dark:text-white">
                          {formatPrice(price)}
                        </span>
                        <span className="text-xs text-[#4A626D] dark:text-[#8FA3AD]">/mês</span>
                      </div>
                      {billingCycle === 'annual' && (
                        <p className="text-[11px] font-mono-tabular text-[#4A626D] dark:text-[#8FA3AD] mt-0.5">
                          Cobrado anualmente ({formatPrice(plan.annualTotalPrice)}/ano)
                        </p>
                      )}
                    </div>

                    <ul className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-[#1E333D]">
                      {plan.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-white/90 leading-relaxed"
                        >
                          <Check
                            className="w-4 h-4 text-[#06B6D4] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 space-y-2">
                    <button
                      type="button"
                      disabled={isCurrent || isBusy}
                      onClick={() => void handleStripeCheckout(plan.id)}
                      className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] whitespace-nowrap ${
                        isCurrent
                          ? 'bg-slate-200 dark:bg-[#132026] text-[#4A626D] dark:text-[#8FA3AD] border border-slate-200 dark:border-[#1E333D]'
                          : plan.highlight
                            ? 'bg-[#00E676] text-[#0A0F12] hover:bg-[#00C866]'
                            : 'bg-[#132026] text-white border border-[#06B6D4]/60 hover:border-[#06B6D4]'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CreditCard className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>
                        {isCurrent
                          ? 'Plano Atual'
                          : isBusy
                            ? 'Abrindo Stripe...'
                            : `Assinar ${plan.name}`}
                      </span>
                    </button>

                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectLocalPreviewPlan(plan.id);
                          onClose();
                        }}
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#1E333D] text-xs font-medium text-slate-700 dark:text-[#8FA3AD] hover:border-[#06B6D4] hover:text-slate-900 dark:hover:text-white transition-colors"
                      >
                        Usar este modo agora (prévia sem cobrança)
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-2 text-xs text-[#4A626D] dark:text-[#8FA3AD]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#06B6D4] shrink-0" aria-hidden="true" />
              <span>Checkout criptografado pelo Stripe em Reais (BRL) com cancelamento a qualquer momento.</span>
            </div>
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#06B6D4] shrink-0" aria-hidden="true" />
              <span>Alterne entre Pessoas Normais e Personal Trainer quando precisar.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

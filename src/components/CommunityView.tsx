import React, { useEffect, useRef, useState } from 'react';
import {
  CreditCard,
  Flame,
  Heart,
  LogIn,
  LogOut,
  MessageCircle,
  MessageSquare,
  Plus,
  Send,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  CommunityChatMessage,
  CommunityPost,
  ConsistencyChallenge,
  FriendAthlete,
  UserProfile,
} from '../types';

interface CommunityViewProps {
  profile: UserProfile;
  isCloudAuthenticated: boolean;
  posts: CommunityPost[];
  friends: FriendAthlete[];
  challenges: ConsistencyChallenge[];
  chatMessages: CommunityChatMessage[];
  onGoogleLogin: () => Promise<void>;
  onGoogleLogout: () => Promise<void>;
  onUpdateProfile: (next: Partial<UserProfile>) => void;
  onCreatePost: (post: {
    type: CommunityPost['type'];
    title: string;
    detail: string;
    metricText: string;
  }) => void;
  onToggleLikePost: (postId: string) => void;
  onAddComment: (postId: string, text: string) => void;
  onToggleFollowFriend: (friendId: string) => void;
  onSendChatMessage: (text: string) => void;
  onToggleJoinChallenge: (challengeId: string) => void;
  onOpenPlans?: () => void;
}

export const CommunityView: React.FC<CommunityViewProps> = ({
  profile,
  isCloudAuthenticated,
  posts,
  friends,
  challenges,
  chatMessages,
  onGoogleLogin,
  onGoogleLogout,
  onUpdateProfile,
  onCreatePost,
  onToggleLikePost,
  onAddComment,
  onToggleFollowFriend,
  onSendChatMessage,
  onToggleJoinChallenge,
  onOpenPlans,
}) => {
  const [subTab, setSubTab] = useState<'feed' | 'friends' | 'chat'>('feed');
  const [showNewPost, setShowNewPost] = useState(false);
  const [showProfileEdit, setShowProfileEdit] = useState(false);

  // New post state
  const [postType, setPostType] = useState<CommunityPost['type']>('Treino');
  const [postTitle, setPostTitle] = useState('');
  const [postDetail, setPostDetail] = useState('');
  const [postMetric, setPostMetric] = useState('');

  // Comment drafts
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  // Chat state
  const [chatText, setChatText] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Login / Edit profile form
  const [loginName, setLoginName] = useState(profile.name);
  const [loginHandle, setLoginHandle] = useState(profile.handle);
  const [loginGoal, setLoginGoal] = useState<UserProfile['goal']>(profile.goal);
  const [loginCref, setLoginCref] = useState(profile.cref || '');
  const [loginSpecialty, setLoginSpecialty] = useState(profile.specialty || '');

  useEffect(() => {
    setLoginName(profile.name);
    setLoginHandle(profile.handle);
    setLoginGoal(profile.goal);
    setLoginCref(profile.cref || '');
    setLoginSpecialty(profile.specialty || '');
  }, [profile.name, profile.handle, profile.goal, profile.cref, profile.specialty]);

  useEffect(() => {
    if (subTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [subTab, chatMessages]);

  const computeInitials = (fullName: string) => {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'HP';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginName.trim()) return;
    const formattedHandle = loginHandle.trim().startsWith('@')
      ? loginHandle.trim()
      : `@${loginHandle.trim() || 'personal'}`;
    onUpdateProfile({
      name: loginName.trim(),
      handle: formattedHandle,
      initials: computeInitials(loginName),
      goal: loginGoal,
      cref: loginCref.trim() || undefined,
      specialty: loginSpecialty.trim() || undefined,
      isLoggedIn: true,
    });
    setShowProfileEdit(false);
  };

  const handleCreatePostSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim()) return;
    onCreatePost({
      type: postType,
      title: postTitle.trim(),
      detail: postDetail.trim() || 'Mais um treino entregue com constância.',
      metricText: postMetric.trim() || 'Treino concluído',
    });
    setPostTitle('');
    setPostDetail('');
    setPostMetric('');
    setShowNewPost(false);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim() || !profile.isLoggedIn) return;
    onSendChatMessage(chatText.trim());
    setChatText('');
  };

  const followingCount = friends.filter((f) => f.following).length;

  const planLabel = (plan: UserProfile['plan']) => {
    if (plan === 'athlete' || plan === 'free') return 'Plano Pessoal';
    return 'Personal Trainer';
  };

  if (!profile.isLoggedIn) {
    return (
      <div className="max-w-lg mx-auto my-6 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#FF4D2E]">Rede de Treinadores & Consultoria</p>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
            Entre com sua conta Google
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Sincronize carteira de alunos, fichas prescritas, cargas, corridas e participe do fórum técnico com outros treinadores.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onGoogleLogin()}
          className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#FF4D2E] hover:bg-[#e84326] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <LogIn className="w-4 h-4" aria-hidden="true" />
          <span>Entrar com Google na Nuvem</span>
        </button>

        <div className="relative py-1 flex items-center gap-3 text-xs text-slate-400">
          <span className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
          <span>ou use apenas neste dispositivo</span>
          <span className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
        </div>

        <form onSubmit={handleProfileSave} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Nome do Personal Trainer
            </label>
            <input
              type="text"
              required
              maxLength={40}
              value={loginName}
              onChange={(e) => setLoginName(e.target.value)}
              placeholder="Ex: Prof. Rafael Mendes"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Usuário (@handle)
              </label>
              <input
                type="text"
                required
                maxLength={30}
                value={loginHandle}
                onChange={(e) => setLoginHandle(e.target.value)}
                placeholder="@rafael.personal"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Registro CREF (opcional)
              </label>
              <input
                type="text"
                maxLength={32}
                value={loginCref}
                onChange={(e) => setLoginCref(e.target.value)}
                placeholder="Ex: CREF 094218-G/SP"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Foco da consultoria
            </label>
            <select
              value={loginGoal}
              onChange={(e) => setLoginGoal(e.target.value as UserProfile['goal'])}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
            >
              <option value="Performance Híbrida">Performance Híbrida</option>
              <option value="Hipertrofia">Hipertrofia</option>
              <option value="Definição & Resistência">Definição & Resistência</option>
              <option value="Força Máxima">Força Máxima</option>
            </select>
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <span>Continuar no modo local</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {!isCloudAuthenticated && (
        <div className="p-4 sm:p-5 rounded-2xl border border-[#FF4D2E]/40 bg-white dark:bg-[#141720] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 text-xs">
            <p className="font-bold text-slate-900 dark:text-white">
              Conecte o Google para conversar com amigos de outros celulares
            </p>
            <p className="text-slate-600 dark:text-slate-400">
              Atualmente você está no modo local. Faça login com Google para publicar no feed compartilhado e salvar tudo na nuvem.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onGoogleLogin()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF4D2E] hover:bg-[#e84326] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>Entrar com Google</span>
          </button>
        </div>
      )}

      {/* Logged-in Athlete Bar + Sub-navigation */}
      <div className="p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FF4D2E] text-white font-display text-xl font-bold flex items-center justify-center shrink-0">
              {profile.initials}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {isCloudAuthenticated ? 'Nuvem Google Conectada' : 'Perfil Local'}
                </span>
                {profile.cref && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-300">
                      {profile.cref}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#FF4D2E]">
                  {planLabel(profile.plan)}
                </span>
              </div>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white leading-tight">
                {profile.name}{' '}
                <span className="text-sm font-sans font-normal text-slate-500 dark:text-slate-400">
                  {profile.handle}
                </span>
              </h1>
              {profile.specialty && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {profile.specialty}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenPlans && (
              <button
                type="button"
                onClick={onOpenPlans}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <CreditCard className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>Assinatura & Planos</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowProfileEdit((v) => !v)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Editar Perfil
            </button>
            <button
              type="button"
              onClick={() => {
                if (isCloudAuthenticated) {
                  void onGoogleLogout();
                } else {
                  onUpdateProfile({ isLoggedIn: false });
                }
              }}
              className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 hover:text-rose-500 inline-flex items-center justify-center gap-1.5"
              title="Sair do perfil"
              aria-label="Sair do perfil"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showProfileEdit && (
          <form
            onSubmit={handleProfileSave}
            className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <div className="space-y-1">
              <label className="text-xs text-slate-500 dark:text-slate-400">Nome</label>
              <input
                type="text"
                required
                value={loginName}
                onChange={(e) => setLoginName(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-slate-500 dark:text-slate-400">@Handle</label>
              <input
                type="text"
                required
                value={loginHandle}
                onChange={(e) => setLoginHandle(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-slate-500 dark:text-slate-400">CREF</label>
              <input
                type="text"
                maxLength={32}
                value={loginCref}
                onChange={(e) => setLoginCref(e.target.value)}
                placeholder="CREF 094218-G/SP"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-slate-500 dark:text-slate-400">Especialidade</label>
              <input
                type="text"
                maxLength={80}
                value={loginSpecialty}
                onChange={(e) => setLoginSpecialty(e.target.value)}
                placeholder="Força & Corrida Híbrida"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-slate-500 dark:text-slate-400">Foco</label>
              <select
                value={loginGoal}
                onChange={(e) => setLoginGoal(e.target.value as UserProfile['goal'])}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              >
                <option value="Performance Híbrida">Performance Híbrida</option>
                <option value="Hipertrofia">Hipertrofia</option>
                <option value="Definição & Resistência">Definição & Resistência</option>
                <option value="Força Máxima">Força Máxima</option>
              </select>
            </div>
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF4D2E] text-white text-xs font-semibold"
            >
              Salvar Perfil
            </button>
          </form>
        )}

        {/* Sub-tab Segmented Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#0B0D12] overflow-x-auto">
            <button
              type="button"
              onClick={() => setSubTab('feed')}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap ${
                subTab === 'feed'
                  ? 'bg-white dark:bg-[#1C202B] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Trophy className="w-3.5 h-3.5 text-[#FF4D2E]" aria-hidden="true" />
              <span>Conquistas ({posts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('friends')}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap ${
                subTab === 'friends'
                  ? 'bg-white dark:bg-[#1C202B] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-[#FF4D2E]" aria-hidden="true" />
              <span>Colegas & Alunos ({followingCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('chat')}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap ${
                subTab === 'chat'
                  ? 'bg-white dark:bg-[#1C202B] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#FF4D2E]" aria-hidden="true" />
              <span>Fórum de Treinadores ({chatMessages.length})</span>
            </button>
          </div>

          {subTab === 'feed' && (
            <button
              type="button"
              onClick={() => setShowNewPost((v) => !v)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF4D2E] hover:bg-[#e84326] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Compartilhar Conquista</span>
            </button>
          )}
        </div>
      </div>

      {/* SubTab 1: Achievement Feed */}
      {subTab === 'feed' && (
        <div className="space-y-4">
          {showNewPost && (
            <form
              onSubmit={handleCreatePostSubmit}
              className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] space-y-4"
            >
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Publicar na Comunidade Hybrid Pulse
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-slate-500 dark:text-slate-400">Tipo</label>
                  <select
                    value={postType}
                    onChange={(e) => setPostType(e.target.value as CommunityPost['type'])}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="Treino">Treino</option>
                    <option value="Corrida">Corrida</option>
                    <option value="PR">Novo Recorde (PR)</option>
                    <option value="Desafio">Desafio</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-slate-500 dark:text-slate-400">
                    Título da conquista *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={postTitle}
                    onChange={(e) => setPostTitle(e.target.value)}
                    placeholder="Ex: Fechei 100kg no Agachamento!"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-slate-500 dark:text-slate-400">
                    Marca / Métrica
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={postMetric}
                    onChange={(e) => setPostMetric(e.target.value)}
                    placeholder="Ex: 100 kg · 5 reps"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <textarea
                rows={2}
                maxLength={220}
                value={postDetail}
                onChange={(e) => setPostDetail(e.target.value)}
                placeholder="Conte como foi seu treino ou dica para motivar a galera..."
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewPost(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#FF4D2E] text-white text-xs font-semibold"
                >
                  Publicar
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {posts.map((post) => (
              <article
                key={post.id}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-display font-bold flex items-center justify-center text-sm shrink-0">
                        {post.authorInitials}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {post.authorName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {post.authorHandle} · {planLabel(post.authorPlan)} · {post.timestamp}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-[#FF4D2E]">
                      {post.type}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {post.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {post.detail}
                    </p>
                  </div>

                  <p className="font-mono-tabular text-xs font-semibold text-slate-800 dark:text-slate-200 pt-2 border-t border-slate-100 dark:border-slate-800">
                    Marca registrada: {post.metricText}
                  </p>
                </div>

                <div className="space-y-3 pt-1">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => onToggleLikePost(post.id)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        post.likedByMe
                          ? 'bg-[#FF4D2E]/15 text-[#FF4D2E]'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Heart
                        className={`w-4 h-4 ${post.likedByMe ? 'fill-[#FF4D2E]' : ''}`}
                        aria-hidden="true"
                      />
                      <span className="font-mono-tabular">{post.likes} Pulsos</span>
                    </button>

                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <MessageCircle className="w-4 h-4" aria-hidden="true" />
                      <span className="font-mono-tabular">
                        {post.comments.length} comentários
                      </span>
                    </span>
                  </div>

                  {post.comments.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {post.comments.map((cm) => (
                        <div key={cm.id} className="text-xs text-slate-600 dark:text-slate-300">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {cm.authorName}:{' '}
                          </span>
                          <span>{cm.text}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const val = (commentDrafts[post.id] || '').trim();
                      if (!val) return;
                      onAddComment(post.id, val);
                      setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      maxLength={140}
                      value={commentDrafts[post.id] || ''}
                      onChange={(e) =>
                        setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                      }
                      placeholder="Escrever comentário..."
                      className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold"
                    >
                      Enviar
                    </button>
                  </form>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* SubTab 2: Friends & Group Challenges */}
      {subTab === 'friends' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] space-y-4">
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Rede de Treinadores & Alunos
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {friends.map((fr) => (
                <div
                  key={fr.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 font-display font-bold text-slate-900 dark:text-white flex items-center justify-center shrink-0">
                      {fr.initials}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {fr.name}{' '}
                        <span className="font-normal text-xs text-slate-500 dark:text-slate-400">
                          {fr.handle}
                        </span>
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {fr.focus} · {fr.streakDays} dias seguidos · PR: {fr.latestPR}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleFollowFriend(fr.id)}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                      fr.following
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        : 'bg-[#FF4D2E] text-white hover:bg-[#e84326]'
                    }`}
                  >
                    {fr.following ? (
                      <>
                        <UserCheck className="w-4 h-4" aria-hidden="true" />
                        <span>Seguindo</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4" aria-hidden="true" />
                        <span>Seguir</span>
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] space-y-4">
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Desafios Coletivos
            </h2>
            <div className="space-y-3">
              {challenges.map((ch) => (
                <div
                  key={ch.id}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>{ch.category}</span>
                    <span className="font-mono-tabular">
                      {ch.participants.toLocaleString('pt-BR')} participantes
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{ch.title}</p>
                  <button
                    type="button"
                    onClick={() => onToggleJoinChallenge(ch.id)}
                    className={`w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                      ch.joined
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-[#FF4D2E] text-white'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{ch.joined ? 'Participando' : 'Entrar no Desafio'}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SubTab 3: Community Live Chat with Logged-in Profile */}
      {subTab === 'chat' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] flex flex-col h-[520px]">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Chat Geral Hybrid Pulse
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Conversando como {profile.name} ({profile.handle})
              </p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.isMe ? 'flex-row-reverse' : 'flex-row'}`}
              >
                <div
                  className={`w-9 h-9 rounded-xl font-display font-bold text-xs flex items-center justify-center shrink-0 ${
                    msg.isMe
                      ? 'bg-[#FF4D2E] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                  }`}
                >
                  {msg.authorInitials}
                </div>
                <div className={`max-w-[78%] space-y-1 ${msg.isMe ? 'items-end text-right' : ''}`}>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {msg.authorName}
                    </span>{' '}
                    · {planLabel(msg.authorPlan)} ·{' '}
                    <span className="font-mono-tabular">{msg.time}</span>
                  </p>
                  <div
                    className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed text-left ${
                      msg.isMe
                        ? 'bg-[#FF4D2E] text-white'
                        : 'bg-slate-100 dark:bg-[#1C202B] text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={handleSendChat}
            className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
          >
            <input
              type="text"
              maxLength={300}
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder={`Enviar mensagem como ${profile.name}...`}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={!chatText.trim()}
              className="min-h-[44px] min-w-[44px] px-4 py-2.5 rounded-xl bg-[#FF4D2E] hover:bg-[#e84326] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
              aria-label="Enviar mensagem no chat da comunidade"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Enviar</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

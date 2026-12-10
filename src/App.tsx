import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Cloud,
  CreditCard,
  Dumbbell,
  Footprints,
  Home,
  LogIn,
  MessageSquare,
  Moon,
  Sparkles,
  Sun,
  TrendingUp,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { CoachAndNutritionView } from './components/CoachAndNutritionView';
import { CommunityView } from './components/CommunityView';
import { ExerciseLibraryView } from './components/ExerciseLibraryView';
import { HomeView } from './components/HomeView';
import { LoadHistoryView } from './components/LoadHistoryView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PlansModal } from './components/PlansModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { formatPace, RunningView } from './components/RunningView';
import { StudentsAndPlansView } from './components/StudentsAndPlansView';
import {
  DEFAULT_USER_PROFILE,
  INITIAL_CHALLENGES,
  INITIAL_COMMUNITY_CHAT,
  INITIAL_EXERCISES,
  INITIAL_FRIENDS,
  INITIAL_LOADS,
  INITIAL_POSTS,
  INITIAL_RUNS,
  INITIAL_STUDENTS,
  INITIAL_WORKOUT_PLANS,
  SELF_ATHLETE_ID,
} from './data/initialData';
import { makeOrderedDocId, signInWithGoogle, signOutFirebase } from './firebase';
import { useCloudSync } from './hooks/useCloudSync';
import { usePersistentState } from './hooks/usePersistentState';
import {
  AppTab,
  CoachChatMessage,
  CommunityChatMessage,
  CommunityPost,
  ConsistencyChallenge,
  Exercise,
  FriendAthlete,
  LoadEntry,
  PlanTier,
  RunEntry,
  StudentClient,
  UserProfile,
  WorkoutPlan,
  WorkoutPlanExercise,
} from './types';

const TRAINER_NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  mobileLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'home', label: 'Início', mobileLabel: 'Início', icon: Home },
  { id: 'students', label: 'Alunos', mobileLabel: 'Alunos', icon: Users },
  { id: 'training', label: 'Treinos', mobileLabel: 'Treinos', icon: Dumbbell },
  { id: 'coach', label: 'Copiloto IA', mobileLabel: 'Copiloto IA', icon: Sparkles },
  { id: 'community', label: 'Comunidade', mobileLabel: 'Comunidade', icon: MessageSquare },
];

const ATHLETE_NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  mobileLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'home', label: 'Início', mobileLabel: 'Início', icon: Home },
  { id: 'training', label: 'Treinos', mobileLabel: 'Treinos', icon: Dumbbell },
  { id: 'students', label: 'Minha Ficha', mobileLabel: 'Ficha', icon: Footprints },
  { id: 'coach', label: 'Personal IA', mobileLabel: 'Personal IA', icon: Sparkles },
  { id: 'community', label: 'Comunidade', mobileLabel: 'Comunidade', icon: MessageSquare },
];

function computeInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [theme, setTheme] = usePersistentState<'dark' | 'light'>('hp_theme_v1', 'dark');
  const [profile, setProfile] = usePersistentState<UserProfile>(
    'hp_profile_v1',
    DEFAULT_USER_PROFILE
  );
  const [students, setStudents] = usePersistentState<StudentClient[]>(
    'hp_students_v1',
    INITIAL_STUDENTS
  );
  const [workoutPlans, setWorkoutPlans] = usePersistentState<WorkoutPlan[]>(
    'hp_workout_plans_v1',
    INITIAL_WORKOUT_PLANS
  );
  const [selectedStudentId, setSelectedStudentId] = usePersistentState<string>(
    'hp_active_student_v1',
    INITIAL_STUDENTS[0].id
  );
  const [exercises, setExercises] = usePersistentState<Exercise[]>(
    'hp_exercises_v1',
    INITIAL_EXERCISES
  );
  const [loads, setLoads] = usePersistentState<LoadEntry[]>('hp_loads_v1', INITIAL_LOADS);
  const [runs, setRuns] = usePersistentState<RunEntry[]>('hp_runs_v1', INITIAL_RUNS);
  const [weeklyRunGoalKm, setWeeklyRunGoalKm] = usePersistentState<number>(
    'hp_weekly_run_goal_v1',
    20
  );
  const [trainingSubTab, setTrainingSubTab] = useState<'library' | 'loads' | 'running'>(
    'library'
  );
  const [challenges, setChallenges] = usePersistentState<ConsistencyChallenge[]>(
    'hp_challenges_v1',
    INITIAL_CHALLENGES
  );
  const [localPosts, setLocalPosts] = usePersistentState<CommunityPost[]>(
    'hp_posts_v1',
    INITIAL_POSTS
  );
  const [localFriends, setLocalFriends] = usePersistentState<FriendAthlete[]>(
    'hp_friends_v1',
    INITIAL_FRIENDS
  );
  const [localCommunityChat, setLocalCommunityChat] = usePersistentState<
    CommunityChatMessage[]
  >('hp_community_chat_v1', INITIAL_COMMUNITY_CHAT);
  const [coachMessages, setCoachMessages] = usePersistentState<CoachChatMessage[]>(
    'hp_coach_messages_v1',
    [
      {
        id: 'welcome-coach',
        role: 'assistant',
        content:
          'Olá, Personal! Sou seu Copiloto Técnico no Hybrid Pulse. Posso revisar periodização híbrida para o aluno ativo, ajustar volumes considerando restrições clínicas, sugerir progressão de cargas ou gerar guias alimentares educativos.',
        timestamp: 'Agora',
      },
    ]
  );

  // Cloud-synced shared community states
  const [cloudPosts, setCloudPosts] = useState<CommunityPost[]>([]);
  const [cloudChat, setCloudChat] = useState<CommunityChatMessage[]>([]);
  const [cloudAthletes, setCloudAthletes] = useState<FriendAthlete[]>([]);

  const todayIso = new Date().toISOString().slice(0, 10);

  const [plansOpen, setPlansOpen] = useState(false);
  const [openCreateStudentForm, setOpenCreateStudentForm] = useState(false);
  const [openPlansTrigger, setOpenPlansTrigger] = useState(0);
  const [preselectedExerciseId, setPreselectedExerciseId] = useState<string | null>(null);
  const [prefilledCoachQuestion, setPrefilledCoachQuestion] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  const [viewAsStudent, setViewAsStudent] = usePersistentState<boolean>(
    'hp_view_as_student_v1',
    false
  );

  const hasTrainerPlan =
    profile.plan !== 'athlete' && profile.plan !== 'free';

  const isTrainerMode = hasTrainerPlan && !viewAsStudent;

  const navItems = isTrainerMode ? TRAINER_NAV_ITEMS : ATHLETE_NAV_ITEMS;

  const personalStreakDays = useMemo(() => {
    const joinedChallenge = challenges.find((c) => c.joined);
    return joinedChallenge ? joinedChallenge.completedDays : 0;
  }, [challenges]);

  const activeStudent = useMemo(() => {
    if (!isTrainerMode) {
      return {
        id: SELF_ATHLETE_ID,
        name: profile.name,
        initials: profile.initials,
        goal: profile.goal,
        level: profile.level,
        age: 30,
        weightKg: 75,
        heightCm: 175,
        weeklyRunGoalKm,
        best5kMinutes: 25,
        status: 'Ativo' as const,
        streakDays: personalStreakDays,
        lastCheckInDate: null,
        restrictions: undefined,
      };
    }
    return (
      students.find((s) => s.id === selectedStudentId) ||
      students[0] ||
      INITIAL_STUDENTS[0]
    );
  }, [
    isTrainerMode,
    students,
    selectedStudentId,
    profile.name,
    profile.initials,
    profile.goal,
    profile.level,
    weeklyRunGoalKm,
    personalStreakDays,
  ]);

  const clientIds = useMemo(() => new Set(students.map((s) => s.id)), [students]);

  const activeStudentLoads = useMemo(() => {
    if (!isTrainerMode) {
      return loads.filter(
        (entry) =>
          entry.studentId === SELF_ATHLETE_ID ||
          (!entry.studentId && !hasTrainerPlan) ||
          (entry.studentId ? !clientIds.has(entry.studentId) && entry.studentId === SELF_ATHLETE_ID : false)
      );
    }
    return loads.filter(
      (entry) =>
        entry.studentId === activeStudent.id ||
        (!entry.studentId && activeStudent.id === students[0]?.id)
    );
  }, [isTrainerMode, hasTrainerPlan, loads, activeStudent.id, students, clientIds]);

  const activeStudentRuns = useMemo(() => {
    if (!isTrainerMode) {
      return runs.filter(
        (entry) =>
          entry.studentId === SELF_ATHLETE_ID ||
          (!entry.studentId && !hasTrainerPlan)
      );
    }
    return runs.filter(
      (entry) =>
        entry.studentId === activeStudent.id ||
        (!entry.studentId && activeStudent.id === students[0]?.id)
    );
  }, [isTrainerMode, hasTrainerPlan, runs, activeStudent.id, students]);

  const activeStudentPlans = useMemo(() => {
    if (!isTrainerMode) {
      return workoutPlans.filter((wp) => wp.studentId === SELF_ATHLETE_ID);
    }
    return workoutPlans.filter((wp) => wp.studentId === activeStudent.id);
  }, [isTrainerMode, workoutPlans, activeStudent.id]);

  const trainerClientLoads = useMemo(
    () => loads.filter((l) => l.studentId !== SELF_ATHLETE_ID),
    [loads]
  );

  const trainerClientRuns = useMemo(
    () => runs.filter((r) => r.studentId !== SELF_ATHLETE_ID),
    [runs]
  );

  const trainerClientPlans = useMemo(
    () => workoutPlans.filter((wp) => wp.studentId !== SELF_ATHLETE_ID),
    [workoutPlans]
  );

  const handleHydrateProfile = useCallback(
    (cloudProf: UserProfile, cloudWeeklyGoal: number) => {
      setProfile(cloudProf);
      setWeeklyRunGoalKm(cloudWeeklyGoal);
    },
    [setProfile, setWeeklyRunGoalKm]
  );

  const handleHydrateStudents = useCallback(
    (cloudStudents: StudentClient[]) => {
      if (cloudStudents.length === 0) return;
      setStudents(cloudStudents);
      setSelectedStudentId((curr) =>
        cloudStudents.some((s) => s.id === curr) ? curr : cloudStudents[0].id
      );
    },
    [setStudents, setSelectedStudentId]
  );

  const handleHydrateWorkoutPlans = useCallback(
    (cloudPlans: WorkoutPlan[]) => {
      setWorkoutPlans(cloudPlans);
    },
    [setWorkoutPlans]
  );

  const handleHydrateCustomExercises = useCallback(
    (customEx: Exercise[]) => {
      setExercises([...customEx, ...INITIAL_EXERCISES]);
    },
    [setExercises]
  );

  const cloud = useCloudSync({
    localProfile: profile,
    localStudents: students,
    localWorkoutPlans: workoutPlans,
    localLoads: loads,
    localRuns: runs,
    localChallenges: challenges,
    localExercises: exercises,
    localWeeklyRunGoalKm: weeklyRunGoalKm,
    onHydrateProfile: handleHydrateProfile,
    onHydrateStudents: handleHydrateStudents,
    onHydrateWorkoutPlans: handleHydrateWorkoutPlans,
    onHydrateCustomExercises: handleHydrateCustomExercises,
    onHydrateLoads: setLoads,
    onHydrateRuns: setRuns,
    onHydrateChallenges: setChallenges,
    onHydrateCoachMessages: setCoachMessages,
    onHydrateCommunityPosts: setCloudPosts,
    onHydrateCommunityChat: setCloudChat,
    onHydrateCloudAthletes: setCloudAthletes,
    onErrorToast: showToast,
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Verify Stripe Checkout Session when redirected back from Stripe (pre-ready integration)
  useEffect(() => {
    if (!cloud.authReady || !cloud.isCloudAuthenticated) return;
    const params = new URLSearchParams(window.location.search);
    const checkoutState = params.get('checkout');
    const sessionId = params.get('session_id');

    if (checkoutState === 'cancelled') {
      showToast('Checkout cancelado. Nenhuma cobrança foi realizada.');
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }

    if (checkoutState === 'success' && sessionId) {
      let active = true;
      (async () => {
        try {
          const token = await cloud.getIdToken();
          if (!token) return;
          const resp = await fetch('/api/stripe/verify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ sessionId }),
          });
          const data = (await resp.json()) as {
            verified?: boolean;
            plan?: PlanTier;
            customerId?: string;
            subscriptionId?: string;
            status?: string;
            error?: string;
          };
          if (!active) return;

          if (resp.ok && data.verified && data.plan) {
            const nextProfile: UserProfile = {
              ...profile,
              plan: data.plan,
              stripeCustomerId: data.customerId,
              stripeSubscriptionId: data.subscriptionId,
              subscriptionStatus: data.status || 'active',
            };
            setProfile(nextProfile);
            await cloud.updateCloudProfile(
              {
                plan: data.plan,
                stripeCustomerId: data.customerId,
                stripeSubscriptionId: data.subscriptionId,
                subscriptionStatus: data.status || 'active',
              },
              nextProfile
            );
            showToast(
              `Assinatura ${data.plan === 'athlete' || data.plan === 'free' ? 'Pessoas Normais' : 'Personal Trainer'} confirmada!`
            );
          } else {
            showToast(data.error || 'Pagamento ainda em processamento no Stripe.');
          }
        } catch {
          if (active) showToast('Não foi possível validar o pagamento agora.');
        } finally {
          window.history.replaceState({}, '', window.location.pathname);
        }
      })();
      return () => {
        active = false;
      };
    }
  }, [cloud.authReady, cloud.isCloudAuthenticated, cloud, profile, setProfile, showToast]);

  const handleGoogleLogin = async () => {
    try {
      await signInWithGoogle();
      showToast('Conta Google conectada! Sincronizando carteira de alunos na nuvem...');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') return;
      showToast('Não foi possível concluir o login com Google.');
    }
  };

  const handleGoogleLogout = async () => {
    try {
      await signOutFirebase();
      setCloudPosts([]);
      setCloudChat([]);
      setCloudAthletes([]);
      showToast('Você saiu da conta na nuvem.');
    } catch {
      showToast('Erro ao sair da conta.');
    }
  };

  // Student CRUD & Check-in handlers
  const handleSaveStudent = (
    studentInput: Omit<StudentClient, 'id' | 'initials' | 'streakDays' | 'lastCheckInDate'>,
    editingId?: string
  ) => {
    if (editingId) {
      let updatedStudent: StudentClient | null = null;
      setStudents((prev) =>
        prev.map((st) => {
          if (st.id !== editingId) return st;
          updatedStudent = {
            ...st,
            ...studentInput,
            initials: computeInitials(studentInput.name),
          };
          return updatedStudent;
        })
      );
      if (cloud.isCloudAuthenticated && updatedStudent) {
        void cloud.upsertCloudStudent(updatedStudent);
      }
      showToast(`Cadastro de ${studentInput.name} atualizado.`);
      return;
    }

    const created: StudentClient = {
      ...studentInput,
      id: makeOrderedDocId('stu'),
      initials: computeInitials(studentInput.name),
      streakDays: 0,
      lastCheckInDate: null,
    };
    setStudents((prev) => [created, ...prev]);
    setSelectedStudentId(created.id);
    if (cloud.isCloudAuthenticated) {
      void cloud.upsertCloudStudent(created);
    }
    showToast(`Aluno "${created.name}" adicionado e selecionado!`);
  };

  const handleCheckInStudent = (studentId: string) => {
    let updated: StudentClient | null = null;
    setStudents((prev) =>
      prev.map((st) => {
        if (st.id !== studentId) return st;
        if (st.lastCheckInDate === todayIso) return st;
        updated = {
          ...st,
          streakDays: st.streakDays + 1,
          lastCheckInDate: todayIso,
        };
        return updated;
      })
    );
    if (updated) {
      if (cloud.isCloudAuthenticated) {
        void cloud.upsertCloudStudent(updated);
      }
      showToast('Treino do aluno marcado como entregue hoje!');
    }
  };

  const handleDeleteStudent = (studentId: string) => {
    if (students.length <= 1) {
      showToast('Mantenha pelo menos 1 aluno ativo na carteira.');
      return;
    }
    const remaining = students.filter((s) => s.id !== studentId);
    setStudents(remaining);
    if (selectedStudentId === studentId && remaining[0]) {
      setSelectedStudentId(remaining[0].id);
    }
    const plansToRemove = workoutPlans.filter((wp) => wp.studentId === studentId);
    setWorkoutPlans((prev) => prev.filter((wp) => wp.studentId !== studentId));
    if (cloud.isCloudAuthenticated) {
      void cloud.deleteCloudStudent(studentId);
      plansToRemove.forEach((wp) => void cloud.deleteCloudWorkoutPlan(wp.id));
    }
    showToast('Aluno removido da carteira.');
  };

  // Workout Plan handlers
  const handleSaveWorkoutPlan = (
    planInput: Omit<WorkoutPlan, 'id' | 'updatedDate'>,
    editingId?: string
  ) => {
    if (editingId) {
      const updatedPlan: WorkoutPlan = {
        ...planInput,
        id: editingId,
        updatedDate: todayIso,
      };
      setWorkoutPlans((prev) =>
        prev.map((wp) => (wp.id === editingId ? updatedPlan : wp))
      );
      if (cloud.isCloudAuthenticated) {
        void cloud.upsertCloudWorkoutPlan(updatedPlan);
      }
      showToast(`Ficha "${updatedPlan.title}" atualizada.`);
      return;
    }

    const created: WorkoutPlan = {
      ...planInput,
      id: makeOrderedDocId('wp'),
      updatedDate: todayIso,
    };
    setWorkoutPlans((prev) => [created, ...prev]);
    if (cloud.isCloudAuthenticated) {
      void cloud.upsertCloudWorkoutPlan(created);
    }
    const targetStudent =
      students.find((s) => s.id === created.studentId) || activeStudent;
    showToast(`Ficha "${created.title}" criada para ${targetStudent.name}!`);
  };

  const handleDeleteWorkoutPlan = (planId: string) => {
    setWorkoutPlans((prev) => prev.filter((wp) => wp.id !== planId));
    if (cloud.isCloudAuthenticated) {
      void cloud.deleteCloudWorkoutPlan(planId);
    }
    showToast('Ficha excluída.');
  };

  const handlePrescribeExerciseToStudent = (ex: Exercise) => {
    const newItem: WorkoutPlanExercise = {
      id: makeOrderedDocId('wpi'),
      exerciseId: ex.id,
      name: ex.name,
      sets: '4',
      reps: ex.setsRecommended.includes('·')
        ? ex.setsRecommended.split('·')[1].trim()
        : '8–10',
      restSec: 90,
      loadTarget: 'RPE 8',
      notes: ex.cues[0],
    };

    const existingPlan = workoutPlans.find((wp) => wp.studentId === activeStudent.id);
    if (existingPlan) {
      const updatedPlan: WorkoutPlan = {
        ...existingPlan,
        items: [...existingPlan.items, newItem],
        updatedDate: todayIso,
      };
      setWorkoutPlans((prev) =>
        prev.map((wp) => (wp.id === existingPlan.id ? updatedPlan : wp))
      );
      if (cloud.isCloudAuthenticated) {
        void cloud.upsertCloudWorkoutPlan(updatedPlan);
      }
      showToast(
        `"${ex.name}" adicionado à ficha "${updatedPlan.title}" de ${activeStudent.name}.`
      );
      return;
    }

    const createdPlan: WorkoutPlan = {
      id: makeOrderedDocId('wp'),
      studentId: activeStudent.id,
      title: `Treino A · ${activeStudent.goal}`,
      focus: ex.muscleGroup,
      daySchedule: 'Segunda e Quinta',
      items: [newItem],
      updatedDate: todayIso,
    };
    setWorkoutPlans((prev) => [createdPlan, ...prev]);
    if (cloud.isCloudAuthenticated) {
      void cloud.upsertCloudWorkoutPlan(createdPlan);
    }
    showToast(`Ficha "${createdPlan.title}" criada com "${ex.name}" para ${activeStudent.name}!`);
  };

  const handleCopyWorkoutForWhatsApp = async (plan: WorkoutPlan, student: StudentClient) => {
    const lines: string[] = [
      `*${plan.title}* — ${student.name}`,
      `Foco: ${plan.focus} | Dias: ${plan.daySchedule}`,
      '',
    ];
    plan.items.forEach((item, idx) => {
      lines.push(
        `${idx + 1}. *${item.name}* — ${item.sets}x ${item.reps} | Carga: ${item.loadTarget} | Desc: ${item.restSec}s${
          item.notes ? `\n   Obs: ${item.notes}` : ''
        }`
      );
    });
    if (plan.runPrescription) {
      lines.push('', `*Corrida prescrita:* ${plan.runPrescription}`);
    }
    if (plan.notes) {
      lines.push('', `*Notas do Personal:* ${plan.notes}`);
    }
    lines.push('', `— ${profile.name}${profile.cref ? ` (${profile.cref})` : ''}`);

    try {
      await navigator.clipboard?.writeText(lines.join('\n'));
      showToast('Ficha copiada! Cole diretamente no WhatsApp do aluno.');
    } catch {
      showToast('Não foi possível acessar a área de transferência.');
    }
  };

  const handleAddExercise = (newEx: Omit<Exercise, 'id' | 'isCustom'>) => {
    const created: Exercise = {
      ...newEx,
      id: makeOrderedDocId('ex'),
      isCustom: true,
    };
    setExercises((prev) => [created, ...prev]);
    if (cloud.isCloudAuthenticated) {
      void cloud.addCloudExercise(created);
    }
    showToast(`Exercício "${created.name}" adicionado à biblioteca.`);
  };

  const handleAddLoad = (entry: Omit<LoadEntry, 'id'>) => {
    const targetStudentId = entry.studentId || activeStudent.id;
    const targetStudent =
      students.find((s) => s.id === targetStudentId) || activeStudent;
    const created: LoadEntry = {
      ...entry,
      studentId: targetStudentId,
      id: makeOrderedDocId('ld'),
    };
    setLoads((prev) => [...prev, created]);
    if (cloud.isCloudAuthenticated) {
      void cloud.addCloudLoad(created);
    }
    showToast(
      `Carga de ${created.weightKg}kg salva para ${targetStudent.name} (${created.exerciseName}).`
    );
  };

  const handleDeleteLoad = (id: string) => {
    setLoads((prev) => prev.filter((item) => item.id !== id));
    if (cloud.isCloudAuthenticated) {
      void cloud.deleteCloudLoad(id);
    }
  };

  const handleAddRun = (entry: Omit<RunEntry, 'id'>) => {
    const targetStudentId = entry.studentId || activeStudent.id;
    const targetStudent =
      students.find((s) => s.id === targetStudentId) || activeStudent;
    const created: RunEntry = {
      ...entry,
      studentId: targetStudentId,
      id: makeOrderedDocId('run'),
    };
    setRuns((prev) => [...prev, created]);
    if (cloud.isCloudAuthenticated) {
      void cloud.addCloudRun(created);
    }
    showToast(
      `Corrida de ${created.distanceKm.toFixed(1)} km (${formatPace(created.distanceKm, created.durationMin)}/km) registrada para ${targetStudent.name}!`
    );
  };

  const handleDeleteRun = (id: string) => {
    setRuns((prev) => prev.filter((item) => item.id !== id));
    if (cloud.isCloudAuthenticated) {
      void cloud.deleteCloudRun(id);
    }
  };

  const handleUpdateStudentWeeklyGoal = (km: number) => {
    setWeeklyRunGoalKm(km);
    let updatedStudent: StudentClient | null = null;
    if (isTrainerMode) {
      setStudents((prev) =>
        prev.map((st) => {
          if (st.id !== activeStudent.id) return st;
          updatedStudent = { ...st, weeklyRunGoalKm: km };
          return updatedStudent;
        })
      );
    }
    if (cloud.isCloudAuthenticated) {
      if (updatedStudent) {
        void cloud.upsertCloudStudent(updatedStudent);
      }
      void cloud.updateCloudProfile({ weeklyRunGoalKm: km }, profile);
    }
  };

  const handleCheckInChallenge = (challengeId: string) => {
    let updatedItem: ConsistencyChallenge | null = null;
    setChallenges((prev) =>
      prev.map((ch) => {
        if (ch.id !== challengeId) return ch;
        if (ch.lastCheckInDate === todayIso || ch.completedDays >= ch.targetDays) {
          return ch;
        }
        updatedItem = {
          ...ch,
          completedDays: ch.completedDays + 1,
          lastCheckInDate: todayIso,
        };
        return updatedItem;
      })
    );
    if (cloud.isCloudAuthenticated && updatedItem) {
      void cloud.upsertCloudChallenge(updatedItem, false);
    }
    showToast('Dia marcado como concluído no desafio da consultoria!');
  };

  const handleToggleJoinChallenge = (challengeId: string) => {
    let updatedItem: ConsistencyChallenge | null = null;
    setChallenges((prev) =>
      prev.map((ch) => {
        if (ch.id !== challengeId) return ch;
        updatedItem = {
          ...ch,
          joined: !ch.joined,
          participants: ch.joined ? ch.participants - 1 : ch.participants + 1,
        };
        return updatedItem;
      })
    );
    if (cloud.isCloudAuthenticated && updatedItem) {
      void cloud.upsertCloudChallenge(updatedItem, false);
    }
  };

  const handleCreateChallenge = (
    title: string,
    subtitle: string,
    targetDays: number
  ) => {
    const created: ConsistencyChallenge = {
      id: makeOrderedDocId('ch'),
      title,
      subtitle,
      category: 'Consultoria',
      targetDays,
      completedDays: 0,
      lastCheckInDate: null,
      participants: students.length || 1,
      rewardBadge: 'Meta da Turma',
      joined: true,
    };
    setChallenges((prev) => [created, ...prev]);
    if (cloud.isCloudAuthenticated) {
      void cloud.upsertCloudChallenge(created, true);
    }
    showToast(`Desafio "${title}" criado para os alunos!`);
  };

  const handleCreatePost = (postInput: {
    type: CommunityPost['type'];
    title: string;
    detail: string;
    metricText: string;
  }) => {
    if (cloud.isCloudAuthenticated) {
      void cloud.createCloudPost(postInput, profile);
      showToast('Registro publicado na nuvem da Comunidade Hybrid Pulse!');
      return;
    }

    const created: CommunityPost = {
      id: `post-${Date.now()}`,
      authorName: profile.name,
      authorHandle: profile.handle,
      authorInitials: profile.initials,
      authorPlan: profile.plan,
      type: postInput.type,
      title: postInput.title,
      detail: postInput.detail,
      metricText: postInput.metricText,
      likes: 1,
      likedByMe: true,
      timestamp: 'Agora',
      comments: [],
    };
    setLocalPosts((prev) => [created, ...prev]);
    showToast('Publicação salva localmente!');
  };

  const handleShareChallengeAchievement = (ch: ConsistencyChallenge) => {
    handleCreatePost({
      type: 'Desafio',
      title: `${ch.completedDays}/${ch.targetDays} dias no desafio ${ch.title}`,
      detail: `Turma mantendo a constância no Hybrid Pulse rumo à marca "${ch.rewardBadge}".`,
      metricText: `${ch.completedDays} dias seguidos`,
    });
    setActiveTab('community');
  };

  const handleSharePR = (entry: LoadEntry) => {
    handleCreatePost({
      type: 'PR',
      title: `${activeStudent.name}: novo marco em ${entry.exerciseName}`,
      detail:
        entry.notes ||
        `Evolução registrada com ${entry.sets} séries de ${entry.reps} repetições na consultoria.`,
      metricText: `${entry.weightKg} kg · ${entry.reps} reps`,
    });
    setActiveTab('community');
  };

  const handleShareRun = (run: RunEntry) => {
    const pace = formatPace(run.distanceKm, run.durationMin);
    handleCreatePost({
      type: 'Corrida',
      title: `${activeStudent.name}: ${run.type} (${run.terrain})`,
      detail:
        run.notes ||
        `Sessão de corrida acompanhada no Hybrid Pulse com pace médio de ${pace}/km.`,
      metricText: `${run.distanceKm.toFixed(1)} km · ${pace}/km`,
    });
    setActiveTab('community');
  };

  const effectivePosts = useMemo(() => {
    if (!cloud.isCloudAuthenticated) return localPosts;
    return cloudPosts.length > 0 ? cloudPosts : localPosts;
  }, [cloud.isCloudAuthenticated, cloudPosts, localPosts]);

  const effectiveFriends = useMemo(() => {
    if (!cloud.isCloudAuthenticated) return localFriends;
    const syncedCloud = cloudAthletes.map((a) => ({
      ...a,
      following: cloud.followingIds.has(a.id),
    }));
    const existingIds = new Set(syncedCloud.map((a) => a.id));
    const fallbackExtras = localFriends.filter((f) => !existingIds.has(f.id));
    return [...syncedCloud, ...fallbackExtras];
  }, [cloud.isCloudAuthenticated, cloudAthletes, cloud.followingIds, localFriends]);

  const effectiveChat = useMemo(() => {
    if (!cloud.isCloudAuthenticated) return localCommunityChat;
    return cloudChat;
  }, [cloud.isCloudAuthenticated, cloudChat, localCommunityChat]);

  const handleToggleLikePost = (postId: string) => {
    const targetCloudPost = cloudPosts.find((p) => p.id === postId);
    if (cloud.isCloudAuthenticated && targetCloudPost) {
      void cloud.toggleCloudPostLike(postId, targetCloudPost.likedByMe);
      return;
    }

    setLocalPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              likedByMe: !p.likedByMe,
              likes: p.likedByMe ? Math.max(0, p.likes - 1) : p.likes + 1,
            }
          : p
      )
    );
  };

  const handleAddComment = (postId: string, text: string) => {
    const targetCloudPost = cloudPosts.find((p) => p.id === postId);
    if (cloud.isCloudAuthenticated && targetCloudPost) {
      void cloud.addCloudComment(postId, text, profile);
      return;
    }

    setLocalPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              comments: [
                ...p.comments,
                {
                  id: `cm-${Date.now()}`,
                  authorName: profile.name,
                  text,
                  time: 'Agora',
                },
              ],
            }
          : p
      )
    );
  };

  const handleToggleFollowFriend = (friendId: string) => {
    const cloudFriend = cloudAthletes.find((f) => f.id === friendId);
    if (cloud.isCloudAuthenticated && cloudFriend) {
      void cloud.toggleCloudFollow(friendId, cloud.followingIds.has(friendId));
      return;
    }

    setLocalFriends((prev) =>
      prev.map((f) => (f.id === friendId ? { ...f, following: !f.following } : f))
    );
  };

  const handleSendCommunityChat = (text: string) => {
    if (cloud.isCloudAuthenticated) {
      void cloud.sendCloudChatMessage(text, profile);
      return;
    }

    const newMsg: CommunityChatMessage = {
      id: `cc-${Date.now()}`,
      authorName: profile.name,
      authorHandle: profile.handle,
      authorInitials: profile.initials,
      authorPlan: profile.plan,
      text,
      time: new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      isMe: true,
    };
    setLocalCommunityChat((prev) => [...prev, newMsg]);
  };

  const handleSelectLocalPreviewPlan = (plan: PlanTier) => {
    const nextProfile = { ...profile, plan };
    setProfile(nextProfile);
    setViewAsStudent(false);
    if (cloud.isCloudAuthenticated) {
      void cloud.updateCloudProfile({ plan }, nextProfile);
    }
    const label =
      plan === 'athlete' || plan === 'free'
        ? 'Plano Pessoas Normais'
        : 'Plano Personal Trainer';
    showToast(`Modo atualizado para ${label}.`);
  };

  const handleUpdateProfile = (next: Partial<UserProfile>) => {
    const merged = { ...profile, ...next };
    setProfile(merged);
    if (cloud.isCloudAuthenticated) {
      void cloud.updateCloudProfile(next, merged);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F8FA] text-[#0A0F12] dark:bg-[#0A0F12] dark:text-[#FFFFFF]">
      {/* Desktop 3-Zone Top Bar + Compact Mobile Header */}
      <header className="sticky top-0 z-40 h-14 lg:h-16 bg-white/90 dark:bg-[#132026]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#1E333D] pt-safe">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 text-left"
          >
            Hybrid Pulse
          </button>

          {/* Zone 2: Desktop Single-Line Navigation Links */}
          <nav
            aria-label="Navegação principal"
            className="hidden lg:flex items-center gap-6"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`min-h-[44px] px-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    isActive
                      ? 'text-slate-900 dark:text-white border-[#06B6D4]'
                      : 'text-[#4A626D] dark:text-[#8FA3AD] border-transparent hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action CTA */}
          <div className="flex items-center shrink-0">
            {isTrainerMode ? (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('students');
                  setOpenCreateStudentForm(true);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Novo Aluno</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setPlansOpen(true)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#00E676] hover:bg-[#00C866] text-[#0A0F12] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ver Planos</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Workspace Utility Strip (below top bar, never inside header) */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4A626D] dark:text-[#8FA3AD]">
        {hasTrainerPlan ? (
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Personal <-> Modo Aluno (Personal's own profile) quick switcher */}
            <div
              role="tablist"
              aria-label="Alternar entre Modo Personal e Meu Perfil Pessoal"
              className="inline-flex items-center p-0.5 rounded-xl bg-slate-200/80 dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={isTrainerMode}
                onClick={() => {
                  if (!isTrainerMode) {
                    setViewAsStudent(false);
                    showToast('Modo Personal ativado.');
                  }
                }}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  isTrainerMode
                    ? 'bg-white dark:bg-[#0A0F12] text-slate-900 dark:text-white border border-[#06B6D4]/70 shadow-sm'
                    : 'text-[#4A626D] dark:text-[#8FA3AD] hover:text-slate-900 dark:hover:text-white border border-transparent'
                }`}
              >
                <Users className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                <span>Modo Personal</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewAsStudent}
                onClick={() => {
                  if (!viewAsStudent) {
                    setViewAsStudent(true);
                    showToast(`Modo Aluno ativado — Perfil pessoal de ${profile.name}.`);
                  }
                }}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  viewAsStudent
                    ? 'bg-[#06B6D4] text-[#0A0F12] shadow-sm'
                    : 'text-[#4A626D] dark:text-[#8FA3AD] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Meu Treino (Aluno)</span>
              </button>
            </div>

            <span className="hidden sm:inline" aria-hidden="true">·</span>

            {isTrainerMode ? (
              <label className="inline-flex items-center gap-1.5">
                <span>Aluno ativo:</span>
                <select
                  aria-label="Selecionar aluno ativo"
                  value={activeStudent.id}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] text-slate-900 dark:text-white font-semibold text-xs hover:border-[#06B6D4]"
                >
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.status})
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span>
                Meu perfil pessoal:{' '}
                <strong className="text-slate-900 dark:text-white">{profile.name}</strong> ·{' '}
                {profile.goal}
              </span>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Meu perfil:{' '}
              <strong className="text-slate-900 dark:text-white">{profile.name}</strong> ·{' '}
              {profile.goal}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {cloud.isCloudAuthenticated ? (
            <button
              type="button"
              onClick={() => setActiveTab('community')}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#06B6D4]/40 bg-[#06B6D4]/10 text-[#0891B2] dark:text-[#06B6D4] inline-flex items-center gap-1.5 font-medium whitespace-nowrap"
            >
              <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {cloud.cloudLoading ? 'Sincronizando...' : 'Nuvem Google Ativa'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleGoogleLogin()}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] text-slate-900 dark:text-white inline-flex items-center gap-1.5 font-semibold hover:border-[#06B6D4] transition-colors whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
              <span>Entrar com Google (Nuvem)</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setPlansOpen(true)}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] text-slate-700 dark:text-[#8FA3AD] inline-flex items-center gap-1.5 hover:border-[#06B6D4] hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            <CreditCard className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
            <span>Planos</span>
          </button>

          <PWAInstallButton />

          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E333D] bg-white dark:bg-[#132026] text-slate-700 dark:text-[#8FA3AD] inline-flex items-center gap-1.5 hover:border-[#06B6D4] hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
            aria-label="Alternar tema claro ou escuro"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                <span>Modo Claro</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                <span>Modo Escuro</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4 pb-24 lg:pb-12">
        {activeTab === 'home' && (
          <HomeView
            profile={profile}
            isTrainerMode={isTrainerMode}
            students={students}
            activeStudent={activeStudent}
            exercises={exercises}
            workoutPlans={isTrainerMode ? trainerClientPlans : activeStudentPlans}
            loads={isTrainerMode ? trainerClientLoads : activeStudentLoads}
            runs={isTrainerMode ? trainerClientRuns : activeStudentRuns}
            challenges={challenges}
            onNavigate={setActiveTab}
            onSelectStudent={(id) => {
              setSelectedStudentId(id);
              const found = students.find((s) => s.id === id);
              if (found) showToast(`Aluno ativo: ${found.name}`);
            }}
            onCheckInStudent={handleCheckInStudent}
            onOpenStudentPlans={(studentId) => {
              setSelectedStudentId(studentId);
              setOpenPlansTrigger((c) => c + 1);
              setActiveTab('students');
            }}
            onOpenLoads={() => {
              setTrainingSubTab('loads');
              setActiveTab('training');
            }}
            onOpenExerciseLoad={(exerciseId) => {
              setPreselectedExerciseId(exerciseId);
              setTrainingSubTab('loads');
              setActiveTab('training');
            }}
            onOpenRunning={() => {
              setTrainingSubTab('running');
              setActiveTab('training');
            }}
            onOpenNewStudent={() => {
              setActiveTab('students');
              setOpenCreateStudentForm(true);
            }}
            onQuickAddLoad={(entry, markCheckIn) => {
              handleAddLoad(entry);
              if (markCheckIn && entry.studentId) {
                handleCheckInStudent(entry.studentId);
              }
            }}
            onQuickAddRun={(entry, markCheckIn) => {
              handleAddRun(entry);
              if (markCheckIn && entry.studentId) {
                handleCheckInStudent(entry.studentId);
              }
            }}
            onQuickSaveWorkoutPlan={(plan) => {
              handleSaveWorkoutPlan(plan);
            }}
            onCheckInChallenge={handleCheckInChallenge}
            onToggleJoinChallenge={handleToggleJoinChallenge}
            onCreateChallenge={handleCreateChallenge}
            onShareChallengeAchievement={handleShareChallengeAchievement}
            onToggleWatchWaitlist={() => {
              const next = !profile.watchWaitlist;
              handleUpdateProfile({ watchWaitlist: next });
              showToast(
                next
                  ? 'Consultoria inscrita no Beta de Relógios!'
                  : 'Inscrição no Beta de Relógios cancelada.'
              );
            }}
            onNotify={showToast}
          />
        )}

        {activeTab === 'students' && (
          <StudentsAndPlansView
            isTrainerMode={isTrainerMode}
            trainerProfile={{ name: profile.name, cref: profile.cref }}
            students={students}
            activeStudent={activeStudent}
            workoutPlans={isTrainerMode ? trainerClientPlans : activeStudentPlans}
            exercises={exercises}
            loads={isTrainerMode ? trainerClientLoads : activeStudentLoads}
            runs={isTrainerMode ? trainerClientRuns : activeStudentRuns}
            openCreateStudentForm={openCreateStudentForm}
            openPlansTrigger={openPlansTrigger}
            onClearOpenCreateStudentForm={() => setOpenCreateStudentForm(false)}
            onSelectStudent={(id) => {
              setSelectedStudentId(id);
              const found = students.find((s) => s.id === id);
              if (found) showToast(`Aluno ativo: ${found.name}`);
            }}
            onSaveStudent={handleSaveStudent}
            onCheckInStudent={handleCheckInStudent}
            onDeleteStudent={handleDeleteStudent}
            onSaveWorkoutPlan={handleSaveWorkoutPlan}
            onDeleteWorkoutPlan={handleDeleteWorkoutPlan}
            onCopyWorkoutForWhatsApp={handleCopyWorkoutForWhatsApp}
            onOpenStudentLoads={() => {
              setTrainingSubTab('loads');
              setActiveTab('training');
            }}
            onOpenStudentRuns={() => {
              setTrainingSubTab('running');
              setActiveTab('training');
            }}
            onAskCoachForStudent={(prompt) => {
              setPrefilledCoachQuestion(prompt);
              setActiveTab('coach');
            }}
            onNotify={showToast}
          />
        )}

        {activeTab === 'training' && (
          <div className="space-y-6">
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-[#132026] border border-slate-200 dark:border-[#1E333D] overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setTrainingSubTab('library')}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  trainingSubTab === 'library'
                    ? 'bg-white dark:bg-[#0A0F12] text-slate-900 dark:text-white border border-[#06B6D4]/70 shadow-sm'
                    : 'text-[#4A626D] dark:text-[#8FA3AD] border border-transparent hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Dumbbell className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                <span>Biblioteca & Prescrição</span>
              </button>
              <button
                type="button"
                onClick={() => setTrainingSubTab('loads')}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  trainingSubTab === 'loads'
                    ? 'bg-white dark:bg-[#0A0F12] text-slate-900 dark:text-white border border-[#06B6D4]/70 shadow-sm'
                    : 'text-[#4A626D] dark:text-[#8FA3AD] border border-transparent hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                <span>Cargas ({activeStudent.initials})</span>
              </button>
              <button
                type="button"
                onClick={() => setTrainingSubTab('running')}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  trainingSubTab === 'running'
                    ? 'bg-white dark:bg-[#0A0F12] text-slate-900 dark:text-white border border-[#06B6D4]/70 shadow-sm'
                    : 'text-[#4A626D] dark:text-[#8FA3AD] border border-transparent hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Footprints className="w-3.5 h-3.5 text-[#06B6D4]" aria-hidden="true" />
                <span>Corrida ({activeStudent.initials})</span>
              </button>
            </div>

            {trainingSubTab === 'library' && (
              <ExerciseLibraryView
                exercises={exercises}
                activeStudentName={activeStudent.name}
                onAddExercise={handleAddExercise}
                onPrescribeExerciseToStudent={handlePrescribeExerciseToStudent}
                onLogLoadForExercise={(exId) => {
                  setPreselectedExerciseId(exId);
                  setTrainingSubTab('loads');
                }}
                onAskCoachAboutExercise={(exName) => {
                  setPrefilledCoachQuestion(
                    `Como posso ajustar a execução e progressão de ${exName} para ${activeStudent.name} (${activeStudent.goal})?`
                  );
                  setActiveTab('coach');
                }}
              />
            )}

            {trainingSubTab === 'loads' && (
              <LoadHistoryView
                exercises={exercises}
                loads={activeStudentLoads}
                studentName={activeStudent.name}
                preselectedExerciseId={preselectedExerciseId}
                onAddLoad={handleAddLoad}
                onDeleteLoad={handleDeleteLoad}
                onSharePR={handleSharePR}
              />
            )}

            {trainingSubTab === 'running' && (
              <RunningView
                runs={activeStudentRuns}
                studentName={activeStudent.name}
                initialBest5kMinutes={activeStudent.best5kMinutes}
                weeklyGoalKm={activeStudent.weeklyRunGoalKm}
                onUpdateWeeklyGoalKm={handleUpdateStudentWeeklyGoal}
                onAddRun={handleAddRun}
                onDeleteRun={handleDeleteRun}
                onShareRun={handleShareRun}
                onAskCoachAboutRun={(prompt) => {
                  setPrefilledCoachQuestion(prompt);
                  setActiveTab('coach');
                }}
              />
            )}
          </div>
        )}

        {activeTab === 'coach' && (
          <CoachAndNutritionView
            isTrainerMode={isTrainerMode}
            profile={profile}
            activeStudent={activeStudent}
            workoutPlans={activeStudentPlans}
            loads={activeStudentLoads}
            runs={activeStudentRuns}
            coachMessages={coachMessages}
            prefilledQuestion={prefilledCoachQuestion}
            onClearPrefilledQuestion={() => setPrefilledCoachQuestion(null)}
            onAddCoachMessage={(msg) => {
              setCoachMessages((prev) => [...prev, msg]);
              if (cloud.isCloudAuthenticated) {
                void cloud.addCloudCoachMessage(msg);
              }
            }}
          />
        )}

        {activeTab === 'community' && (
          <CommunityView
            profile={profile}
            isCloudAuthenticated={cloud.isCloudAuthenticated}
            posts={effectivePosts}
            friends={effectiveFriends}
            challenges={challenges}
            chatMessages={effectiveChat}
            onGoogleLogin={handleGoogleLogin}
            onGoogleLogout={handleGoogleLogout}
            onUpdateProfile={handleUpdateProfile}
            onCreatePost={handleCreatePost}
            onToggleLikePost={handleToggleLikePost}
            onAddComment={handleAddComment}
            onToggleFollowFriend={handleToggleFollowFriend}
            onSendChatMessage={handleSendCommunityChat}
            onToggleJoinChallenge={handleToggleJoinChallenge}
            onOpenPlans={() => setPlansOpen(true)}
          />
        )}
      </main>

      {/* Fixed Mobile Bottom Tab Bar (Thumb Zone) */}
      <nav
        aria-label="Navegação inferior móvel"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#132026]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#1E333D] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  isActive
                    ? 'text-[#06B6D4]'
                    : 'text-[#4A626D] dark:text-[#8FA3AD]'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineIndicator />

      {/* Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 px-4 py-3 rounded-2xl bg-[#132026] text-white text-xs font-semibold shadow-xl border border-[#06B6D4]/50"
        >
          {toastMessage}
        </div>
      )}

      {/* Pre-ready Subscription & Stripe Integration Modal */}
      <PlansModal
        isOpen={plansOpen}
        profile={profile}
        isCloudAuthenticated={cloud.isCloudAuthenticated}
        getIdToken={cloud.getIdToken}
        onGoogleLogin={handleGoogleLogin}
        onSelectLocalPreviewPlan={handleSelectLocalPreviewPlan}
        onClose={() => setPlansOpen(false)}
      />
    </div>
  );
}

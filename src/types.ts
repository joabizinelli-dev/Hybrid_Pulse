export type PlanTier = 'athlete' | 'trainer' | 'free' | 'pro' | 'elite';

export type AppTab = 'home' | 'students' | 'training' | 'coach' | 'community';

export interface UserProfile {
  id: string;
  name: string;
  handle: string;
  initials: string;
  email?: string;
  cref?: string;
  specialty?: string;
  goal: 'Hipertrofia' | 'Performance Híbrida' | 'Definição & Resistência' | 'Força Máxima';
  level: 'Iniciante' | 'Intermediário' | 'Avançado';
  plan: PlanTier;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  subscriptionStatus?: string;
  isLoggedIn: boolean;
  watchWaitlist: boolean;
}

export type StudentStatus = 'Ativo' | 'Atenção' | 'Pausa';

export interface StudentClient {
  id: string;
  name: string;
  initials: string;
  goal: UserProfile['goal'];
  level: UserProfile['level'];
  age: number;
  weightKg: number;
  heightCm: number;
  weeklyRunGoalKm: number;
  best5kMinutes: number;
  restrictions?: string;
  status: StudentStatus;
  streakDays: number;
  lastCheckInDate: string | null;
}

export interface WorkoutPlanExercise {
  id: string;
  exerciseId?: string;
  name: string;
  sets: string;
  reps: string;
  restSec: number;
  loadTarget: string;
  notes?: string;
}

export interface WorkoutPlan {
  id: string;
  studentId: string;
  title: string;
  focus: string;
  daySchedule: string;
  items: WorkoutPlanExercise[];
  runPrescription?: string;
  notes?: string;
  updatedDate: string; // YYYY-MM-DD
}

export type ExerciseCategory = 'Força' | 'Híbrido & Cardio' | 'Mobilidade & Core' | 'Funcional';

export interface Exercise {
  id: string;
  name: string;
  category: ExerciseCategory;
  muscleGroup: string;
  equipment: string;
  difficulty: 'Base' | 'Intermediário' | 'Avançado';
  setsRecommended: string;
  cues: string[];
  mistakes: string[];
  isCustom?: boolean;
}

export interface LoadEntry {
  id: string;
  studentId?: string;
  exerciseId: string;
  exerciseName: string;
  weightKg: number;
  reps: number;
  sets: number;
  rpe: number;
  notes?: string;
  date: string; // YYYY-MM-DD
}

export interface ConsistencyChallenge {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  targetDays: number;
  completedDays: number;
  lastCheckInDate: string | null;
  participants: number;
  rewardBadge: string;
  joined: boolean;
}

export interface NutritionLesson {
  id: string;
  title: string;
  category: string;
  readTime: string;
  summary: string;
  keyTakeaways: string[];
  practicalSwap: string;
}

export interface NutritionPlanResponse {
  summary: string;
  hydrationTip: string;
  meals: Array<{
    name: string;
    timing: string;
    foods: string[];
    whyItWorks: string;
    approxKcal: number;
  }>;
}

export interface CommunityComment {
  id: string;
  authorId?: string;
  authorName: string;
  text: string;
  time: string;
}

export interface CommunityPost {
  id: string;
  authorId?: string;
  authorName: string;
  authorHandle: string;
  authorInitials: string;
  authorPlan: PlanTier;
  type: 'PR' | 'Desafio' | 'Treino' | 'Corrida';
  title: string;
  detail: string;
  metricText: string;
  likes: number;
  likedByMe: boolean;
  timestamp: string;
  comments: CommunityComment[];
}

export interface FriendAthlete {
  id: string;
  name: string;
  handle: string;
  initials: string;
  focus: string;
  streakDays: number;
  weeklySessions: number;
  latestPR: string;
  following: boolean;
}

export interface CommunityChatMessage {
  id: string;
  authorId?: string;
  authorName: string;
  authorHandle: string;
  authorInitials: string;
  authorPlan: PlanTier;
  text: string;
  time: string;
  isMe: boolean;
}

export interface CoachChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export type RunType = 'Rodagem' | 'Intervalado' | 'Tempo Run' | 'Longão' | 'Prova';

export type RunTerrain = 'Asfalto' | 'Esteira' | 'Parque / Terra' | 'Pista';

export interface RunEntry {
  id: string;
  studentId?: string;
  type: RunType;
  distanceKm: number;
  durationMin: number;
  terrain: RunTerrain;
  rpe: number;
  notes?: string;
  date: string; // YYYY-MM-DD
}

export interface RunningTemplate {
  id: string;
  title: string;
  type: RunType;
  targetDistance: string;
  intensity: string;
  structure: string;
  hybridTip: string;
}

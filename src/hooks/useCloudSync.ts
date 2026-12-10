import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  makeOrderedDocId,
  OperationType,
} from '../firebase';
import {
  CoachChatMessage,
  CommunityChatMessage,
  CommunityComment,
  CommunityPost,
  ConsistencyChallenge,
  Exercise,
  FriendAthlete,
  LoadEntry,
  RunEntry,
  StudentClient,
  UserProfile,
  WorkoutPlan,
  WorkoutPlanExercise,
} from '../types';

function computeInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase().slice(0, 4);
}

function sanitizeHandle(raw: string, fallbackName: string): string {
  const base = (raw || fallbackName || 'personal')
    .toLowerCase()
    .replace(/\s+/g, '.')
    .replace(/[^a-z0-9._@-]/g, '');
  const withAt = base.startsWith('@') ? base : `@${base}`;
  return withAt.length >= 2 ? withAt.slice(0, 32) : '@personal';
}

function clampStr(val: string, max: number, fallback = '-'): string {
  const trimmed = val.trim();
  if (!trimmed) return fallback.slice(0, max);
  return trimmed.slice(0, max);
}

function sanitizeId(id: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  return cleaned || makeOrderedDocId('item');
}

function sanitizePlanItems(items: WorkoutPlanExercise[]): WorkoutPlanExercise[] {
  return items.slice(0, 20).map((item, idx) => ({
    id: sanitizeId(item.id || `wpi-${idx}`),
    ...(item.exerciseId ? { exerciseId: sanitizeId(item.exerciseId) } : {}),
    name: clampStr(item.name, 80, 'Exercício'),
    sets: clampStr(item.sets, 20, '3'),
    reps: clampStr(item.reps, 30, '10'),
    restSec: Math.max(15, Math.min(600, Number(item.restSec) || 60)),
    loadTarget: clampStr(item.loadTarget, 40, 'RPE 8'),
    ...(item.notes ? { notes: clampStr(item.notes, 140) } : {}),
  }));
}

function formatTsTime(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Agora';
}

function formatTsRelative(ts: unknown): string {
  if (ts instanceof Timestamp) {
    const diffMin = Math.floor((Date.now() - ts.toMillis()) / 60000);
    if (diffMin < 1) return 'Agora';
    if (diffMin < 60) return `Há ${diffMin} min`;
    const diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return `Há ${diffH}h`;
    return ts.toDate().toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
    });
  }
  return 'Agora';
}

function tsMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  return 0;
}

export interface CloudSyncCallbacks {
  localProfile: UserProfile;
  localStudents: StudentClient[];
  localWorkoutPlans: WorkoutPlan[];
  localLoads: LoadEntry[];
  localRuns: RunEntry[];
  localChallenges: ConsistencyChallenge[];
  localExercises: Exercise[];
  localWeeklyRunGoalKm: number;
  onHydrateProfile: (profile: UserProfile, weeklyGoalKm: number) => void;
  onHydrateStudents: (students: StudentClient[]) => void;
  onHydrateWorkoutPlans: (plans: WorkoutPlan[]) => void;
  onHydrateCustomExercises: (customExercises: Exercise[]) => void;
  onHydrateLoads: (loads: LoadEntry[]) => void;
  onHydrateRuns: (runs: RunEntry[]) => void;
  onHydrateChallenges: (challenges: ConsistencyChallenge[]) => void;
  onHydrateCoachMessages: (messages: CoachChatMessage[]) => void;
  onHydrateCommunityPosts: (posts: CommunityPost[]) => void;
  onHydrateCommunityChat: (messages: CommunityChatMessage[]) => void;
  onHydrateCloudAthletes: (athletes: FriendAthlete[]) => void;
  onErrorToast: (msg: string) => void;
}

export function useCloudSync(callbacks: CloudSyncCallbacks) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());

  const cbRef = useRef(callbacks);
  cbRef.current = callbacks;

  const followingSetRef = useRef<Set<string>>(new Set());
  followingSetRef.current = followingIds;

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const uid = firebaseUser?.uid || null;
  const isCloudVerified = Boolean(firebaseUser && firebaseUser.emailVerified);

  // Sync private trainer document & subcollections on sign-in
  useEffect(() => {
    if (!authReady || !uid || !isCloudVerified || !firebaseUser) return;

    let cancelled = false;
    setCloudLoading(true);

    const bootstrapAndLoad = async () => {
      try {
        const userRef = doc(db, 'users', uid);
        let userSnap;
        try {
          userSnap = await getDoc(userRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        }

        const cb = cbRef.current;
        let hydratedProfile: UserProfile;
        let hydratedWeeklyGoal = cb.localWeeklyRunGoalKm;

        if (!userSnap.exists()) {
          const displayName = clampStr(
            firebaseUser.displayName || cb.localProfile.name || 'Personal Pulse',
            60,
            'Personal Pulse'
          );
          const handle = sanitizeHandle(
            firebaseUser.email?.split('@')[0] || cb.localProfile.handle,
            displayName
          );
          const initials = computeInitials(displayName);

          hydratedProfile = {
            ...cb.localProfile,
            id: uid,
            name: displayName,
            handle,
            initials,
            email: firebaseUser.email || undefined,
            isLoggedIn: true,
          };

          try {
            await setDoc(userRef, {
              uid,
              name: hydratedProfile.name,
              handle: hydratedProfile.handle,
              initials: hydratedProfile.initials,
              ...(hydratedProfile.email ? { email: hydratedProfile.email.slice(0, 120) } : {}),
              ...(hydratedProfile.cref ? { cref: clampStr(hydratedProfile.cref, 30) } : {}),
              ...(hydratedProfile.specialty
                ? { specialty: clampStr(hydratedProfile.specialty, 60) }
                : {}),
              goal: hydratedProfile.goal,
              level: hydratedProfile.level,
              plan: hydratedProfile.plan,
              weeklyRunGoalKm: Math.max(1, Math.min(250, hydratedWeeklyGoal)),
              watchWaitlist: Boolean(hydratedProfile.watchWaitlist),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
          }

          // One-time seed of local students, workout plans, workouts, runs, challenges, custom exercises
          const batch = writeBatch(db);
          let batchCount = 0;

          for (const st of cb.localStudents.slice(0, 15)) {
            const stId = sanitizeId(st.id);
            batch.set(doc(db, 'users', uid, 'students', stId), {
              ownerId: uid,
              name: clampStr(st.name, 60),
              initials: clampStr(st.initials || computeInitials(st.name), 4),
              goal: st.goal,
              level: st.level,
              age: Math.max(12, Math.min(100, st.age)),
              weightKg: Math.max(30, Math.min(250, st.weightKg)),
              heightCm: Math.max(120, Math.min(230, st.heightCm)),
              weeklyRunGoalKm: Math.max(1, Math.min(250, st.weeklyRunGoalKm)),
              best5kMinutes: Math.max(12, Math.min(90, st.best5kMinutes)),
              ...(st.restrictions ? { restrictions: clampStr(st.restrictions, 240) } : {}),
              status: st.status,
              streakDays: Math.max(0, Math.min(10000, st.streakDays)),
              lastCheckInDate: st.lastCheckInDate || null,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            batchCount++;
          }

          for (const wp of cb.localWorkoutPlans.slice(0, 20)) {
            const wpId = sanitizeId(wp.id);
            batch.set(doc(db, 'users', uid, 'workoutPlans', wpId), {
              ownerId: uid,
              studentId: sanitizeId(wp.studentId),
              title: clampStr(wp.title, 80),
              focus: clampStr(wp.focus, 80),
              daySchedule: clampStr(wp.daySchedule, 60),
              items: sanitizePlanItems(wp.items),
              ...(wp.runPrescription ? { runPrescription: clampStr(wp.runPrescription, 240) } : {}),
              ...(wp.notes ? { notes: clampStr(wp.notes, 240) } : {}),
              updatedDate: /^\d{4}-\d{2}-\d{2}$/.test(wp.updatedDate)
                ? wp.updatedDate
                : new Date().toISOString().slice(0, 10),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            batchCount++;
          }

          for (const ch of cb.localChallenges.slice(0, 8)) {
            const chId = sanitizeId(ch.id);
            batch.set(doc(db, 'users', uid, 'challenges', chId), {
              ownerId: uid,
              title: clampStr(ch.title, 80),
              subtitle: clampStr(ch.subtitle, 160),
              category: clampStr(ch.category, 40),
              targetDays: Math.max(1, Math.min(365, ch.targetDays)),
              completedDays: Math.max(0, Math.min(365, ch.completedDays)),
              lastCheckInDate: ch.lastCheckInDate || null,
              participants: Math.max(1, Math.min(1000000, ch.participants)),
              rewardBadge: clampStr(ch.rewardBadge, 60),
              joined: Boolean(ch.joined),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            batchCount++;
          }

          for (const ld of cb.localLoads.slice(-15)) {
            const ldId = sanitizeId(ld.id);
            batch.set(doc(db, 'users', uid, 'loads', ldId), {
              ownerId: uid,
              ...(ld.studentId ? { studentId: sanitizeId(ld.studentId) } : {}),
              exerciseId: sanitizeId(ld.exerciseId),
              exerciseName: clampStr(ld.exerciseName, 80),
              weightKg: Math.max(0.5, Math.min(600, ld.weightKg)),
              reps: Math.max(1, Math.min(200, ld.reps)),
              sets: Math.max(1, Math.min(50, ld.sets)),
              rpe: Math.max(1, Math.min(10, ld.rpe)),
              ...(ld.notes ? { notes: clampStr(ld.notes, 160) } : {}),
              date: /^\d{4}-\d{2}-\d{2}$/.test(ld.date)
                ? ld.date
                : new Date().toISOString().slice(0, 10),
              createdAt: serverTimestamp(),
            });
            batchCount++;
          }

          for (const run of cb.localRuns.slice(-12)) {
            const runId = sanitizeId(run.id);
            batch.set(doc(db, 'users', uid, 'runs', runId), {
              ownerId: uid,
              ...(run.studentId ? { studentId: sanitizeId(run.studentId) } : {}),
              type: run.type,
              distanceKm: Math.max(0.1, Math.min(250, run.distanceKm)),
              durationMin: Math.max(1, Math.min(1440, run.durationMin)),
              terrain: run.terrain,
              rpe: Math.max(1, Math.min(10, run.rpe)),
              ...(run.notes ? { notes: clampStr(run.notes, 160) } : {}),
              date: /^\d{4}-\d{2}-\d{2}$/.test(run.date)
                ? run.date
                : new Date().toISOString().slice(0, 10),
              createdAt: serverTimestamp(),
            });
            batchCount++;
          }

          for (const ex of cb.localExercises.filter((e) => e.isCustom).slice(0, 8)) {
            const exId = sanitizeId(ex.id);
            batch.set(doc(db, 'users', uid, 'exercises', exId), {
              ownerId: uid,
              name: clampStr(ex.name, 80),
              category: ex.category,
              muscleGroup: clampStr(ex.muscleGroup, 80),
              equipment: clampStr(ex.equipment, 60),
              difficulty: ex.difficulty,
              setsRecommended: clampStr(ex.setsRecommended, 60),
              cues: ex.cues.slice(0, 10).map((c) => clampStr(c, 240)),
              mistakes: ex.mistakes.slice(0, 10).map((m) => clampStr(m, 240)),
              createdAt: serverTimestamp(),
            });
            batchCount++;
          }

          if (batchCount > 0) {
            try {
              await batch.commit();
            } catch (err) {
              handleFirestoreError(err, OperationType.WRITE, `users/${uid}/seed`);
            }
          }
        } else {
          const data = userSnap.data();
          hydratedWeeklyGoal =
            typeof data.weeklyRunGoalKm === 'number' ? data.weeklyRunGoalKm : 20;
          hydratedProfile = {
            id: uid,
            name: String(data.name || firebaseUser.displayName || 'Personal Pulse'),
            handle: String(data.handle || '@personal'),
            initials: String(data.initials || 'HP'),
            email: data.email ? String(data.email) : firebaseUser.email || undefined,
            cref: data.cref ? String(data.cref) : undefined,
            specialty: data.specialty ? String(data.specialty) : undefined,
            goal: (data.goal as UserProfile['goal']) || 'Performance Híbrida',
            level: (data.level as UserProfile['level']) || 'Avançado',
            plan: (data.plan as UserProfile['plan']) || 'pro',
            stripeCustomerId: data.stripeCustomerId
              ? String(data.stripeCustomerId)
              : undefined,
            stripeSubscriptionId: data.stripeSubscriptionId
              ? String(data.stripeSubscriptionId)
              : undefined,
            subscriptionStatus: data.subscriptionStatus
              ? String(data.subscriptionStatus)
              : undefined,
            watchWaitlist: Boolean(data.watchWaitlist),
            isLoggedIn: true,
          };
        }

        if (cancelled) return;
        cb.onHydrateProfile(hydratedProfile, hydratedWeeklyGoal);

        // Fetch bounded personal subcollections in parallel
        const [
          studentSnap,
          planSnap,
          exSnap,
          loadSnap,
          runSnap,
          chSnap,
          coachSnap,
          folSnap,
        ] = await Promise.all([
          getDocs(query(collection(db, 'users', uid, 'students'), limit(60))).catch((err) =>
            handleFirestoreError(err, OperationType.LIST, `users/${uid}/students`)
          ),
          getDocs(query(collection(db, 'users', uid, 'workoutPlans'), limit(100))).catch(
            (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/workoutPlans`)
          ),
          getDocs(query(collection(db, 'users', uid, 'exercises'), limit(50))).catch((err) =>
            handleFirestoreError(err, OperationType.LIST, `users/${uid}/exercises`)
          ),
          getDocs(query(collection(db, 'users', uid, 'loads'), limit(150))).catch((err) =>
            handleFirestoreError(err, OperationType.LIST, `users/${uid}/loads`)
          ),
          getDocs(query(collection(db, 'users', uid, 'runs'), limit(120))).catch((err) =>
            handleFirestoreError(err, OperationType.LIST, `users/${uid}/runs`)
          ),
          getDocs(query(collection(db, 'users', uid, 'challenges'), limit(40))).catch((err) =>
            handleFirestoreError(err, OperationType.LIST, `users/${uid}/challenges`)
          ),
          getDocs(query(collection(db, 'users', uid, 'coachMessages'), limit(60))).catch(
            (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/coachMessages`)
          ),
          getDocs(query(collection(db, 'users', uid, 'following'), limit(100))).catch((err) =>
            handleFirestoreError(err, OperationType.LIST, `users/${uid}/following`)
          ),
        ]);

        if (cancelled) return;

        if (studentSnap.docs.length > 0) {
          const cloudStudents: StudentClient[] = studentSnap.docs.map((d) => {
            const v = d.data();
            return {
              id: d.id,
              name: String(v.name),
              initials: String(v.initials || computeInitials(String(v.name || 'AL'))),
              goal: (v.goal as StudentClient['goal']) || 'Performance Híbrida',
              level: (v.level as StudentClient['level']) || 'Intermediário',
              age: Number(v.age || 28),
              weightKg: Number(v.weightKg || 70),
              heightCm: Number(v.heightCm || 170),
              weeklyRunGoalKm: Number(v.weeklyRunGoalKm || 15),
              best5kMinutes: Number(v.best5kMinutes || 26),
              restrictions: v.restrictions ? String(v.restrictions) : undefined,
              status: (v.status as StudentClient['status']) || 'Ativo',
              streakDays: Number(v.streakDays || 0),
              lastCheckInDate: v.lastCheckInDate ? String(v.lastCheckInDate) : null,
            };
          });
          cb.onHydrateStudents(cloudStudents);
        }

        if (planSnap.docs.length > 0) {
          const cloudPlans: WorkoutPlan[] = planSnap.docs.map((d) => {
            const v = d.data();
            return {
              id: d.id,
              studentId: String(v.studentId),
              title: String(v.title),
              focus: String(v.focus),
              daySchedule: String(v.daySchedule),
              items: Array.isArray(v.items) ? (v.items as WorkoutPlanExercise[]) : [],
              runPrescription: v.runPrescription ? String(v.runPrescription) : undefined,
              notes: v.notes ? String(v.notes) : undefined,
              updatedDate: String(v.updatedDate || new Date().toISOString().slice(0, 10)),
            };
          });
          cb.onHydrateWorkoutPlans(cloudPlans);
        }

        const customExercises: Exercise[] = exSnap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            name: String(v.name),
            category: v.category,
            muscleGroup: String(v.muscleGroup),
            equipment: String(v.equipment),
            difficulty: v.difficulty,
            setsRecommended: String(v.setsRecommended),
            cues: Array.isArray(v.cues) ? v.cues.map(String) : [],
            mistakes: Array.isArray(v.mistakes) ? v.mistakes.map(String) : [],
            isCustom: true,
          };
        });
        cb.onHydrateCustomExercises(customExercises);

        const cloudLoads: LoadEntry[] = loadSnap.docs
          .map((d) => {
            const v = d.data();
            return {
              id: d.id,
              ...(v.studentId ? { studentId: String(v.studentId) } : {}),
              exerciseId: String(v.exerciseId),
              exerciseName: String(v.exerciseName),
              weightKg: Number(v.weightKg),
              reps: Number(v.reps),
              sets: Number(v.sets),
              rpe: Number(v.rpe),
              notes: v.notes ? String(v.notes) : undefined,
              date: String(v.date),
            };
          })
          .sort((a, b) => a.date.localeCompare(b.date));
        cb.onHydrateLoads(cloudLoads);

        const cloudRuns: RunEntry[] = runSnap.docs
          .map((d) => {
            const v = d.data();
            return {
              id: d.id,
              ...(v.studentId ? { studentId: String(v.studentId) } : {}),
              type: v.type,
              distanceKm: Number(v.distanceKm),
              durationMin: Number(v.durationMin),
              terrain: v.terrain,
              rpe: Number(v.rpe),
              notes: v.notes ? String(v.notes) : undefined,
              date: String(v.date),
            };
          })
          .sort((a, b) => a.date.localeCompare(b.date));
        cb.onHydrateRuns(cloudRuns);

        if (chSnap.docs.length > 0) {
          const cloudChallenges: ConsistencyChallenge[] = chSnap.docs.map((d) => {
            const v = d.data();
            return {
              id: d.id,
              title: String(v.title),
              subtitle: String(v.subtitle),
              category: String(v.category),
              targetDays: Number(v.targetDays),
              completedDays: Number(v.completedDays),
              lastCheckInDate: v.lastCheckInDate ? String(v.lastCheckInDate) : null,
              participants: Number(v.participants),
              rewardBadge: String(v.rewardBadge),
              joined: Boolean(v.joined),
            };
          });
          cb.onHydrateChallenges(cloudChallenges);
        }

        if (coachSnap.docs.length > 0) {
          const msgs: CoachChatMessage[] = coachSnap.docs
            .map((d) => ({
              id: d.id,
              role: d.data().role as 'user' | 'assistant',
              content: String(d.data().content),
              timestamp: String(d.data().timestamp),
              _ms: tsMillis(d.data().createdAt),
            }))
            .sort((a, b) => a._ms - b._ms)
            .map(({ _ms: _, ...rest }) => rest);
          cb.onHydrateCoachMessages(msgs);
        }

        const folSet = new Set<string>(folSnap.docs.map((d) => d.id));
        setFollowingIds(folSet);

        // Publish public non-PII coach card for multi-user community
        const studentCount = studentSnap.docs.length || cb.localStudents.length;
        const streak = chSnap.docs.reduce(
          (max, d) =>
            d.data().joined ? Math.max(max, Number(d.data().completedDays || 0)) : max,
          0
        );
        try {
          await setDoc(
            doc(db, 'athletes', uid),
            {
              uid,
              name: hydratedProfile.name,
              handle: hydratedProfile.handle,
              initials: hydratedProfile.initials,
              plan: hydratedProfile.plan,
              focus: hydratedProfile.specialty || hydratedProfile.goal,
              streakDays: streak,
              latestPR: `Consultoria · ${studentCount} alunos`,
              visibility: 'community',
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `athletes/${uid}`);
        }
      } catch (err) {
        if (!cancelled) {
          cbRef.current.onErrorToast(
            'Não foi possível sincronizar todos os dados da nuvem.'
          );
          console.error(err);
        }
      } finally {
        if (!cancelled) setCloudLoading(false);
      }
    };

    void bootstrapAndLoad();
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, isCloudVerified, firebaseUser]);

  // Live listener on private user profile
  useEffect(() => {
    if (!authReady || !uid || !isCloudVerified) return;
    const unsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!snap.exists()) return;
        const v = snap.data();
        const weeklyGoal =
          typeof v.weeklyRunGoalKm === 'number' ? v.weeklyRunGoalKm : 20;
        cbRef.current.onHydrateProfile(
          {
            id: uid,
            name: String(v.name || 'Personal Pulse'),
            handle: String(v.handle || '@personal'),
            initials: String(v.initials || 'HP'),
            email: v.email ? String(v.email) : undefined,
            cref: v.cref ? String(v.cref) : undefined,
            specialty: v.specialty ? String(v.specialty) : undefined,
            goal: (v.goal as UserProfile['goal']) || 'Performance Híbrida',
            level: (v.level as UserProfile['level']) || 'Avançado',
            plan: (v.plan as UserProfile['plan']) || 'pro',
            stripeCustomerId: v.stripeCustomerId ? String(v.stripeCustomerId) : undefined,
            stripeSubscriptionId: v.stripeSubscriptionId
              ? String(v.stripeSubscriptionId)
              : undefined,
            subscriptionStatus: v.subscriptionStatus
              ? String(v.subscriptionStatus)
              : undefined,
            watchWaitlist: Boolean(v.watchWaitlist),
            isLoggedIn: true,
          },
          weeklyGoal
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      }
    );
    return unsub;
  }, [authReady, uid, isCloudVerified]);

  // Live multi-user community listeners (Posts, Chat, Public Coaches/Athletes)
  useEffect(() => {
    if (!authReady || !uid || !isCloudVerified) return;

    const postsQuery = query(
      collection(db, 'communityPosts'),
      where('visibility', '==', 'community'),
      limit(30)
    );
    const unsubPosts = onSnapshot(
      postsQuery,
      (snapshot) => {
        void (async () => {
          try {
            const hydrated: CommunityPost[] = await Promise.all(
              snapshot.docs.map(async (d) => {
                const v = d.data();
                const [likeSnap, commentsSnap] = await Promise.all([
                  getDoc(doc(db, 'communityPosts', d.id, 'likes', uid)).catch(() => null),
                  getDocs(
                    query(collection(db, 'communityPosts', d.id, 'comments'), limit(15))
                  ).catch(() => null),
                ]);

                const comments: CommunityComment[] = (commentsSnap?.docs || [])
                  .map((c) => ({
                    id: c.id,
                    authorId: c.data().authorId ? String(c.data().authorId) : undefined,
                    authorName: String(c.data().authorName || 'Treinador'),
                    text: String(c.data().text || ''),
                    time: formatTsRelative(c.data().createdAt),
                    _ms: tsMillis(c.data().createdAt),
                  }))
                  .sort((a, b) => a._ms - b._ms)
                  .map(({ _ms: _, ...rest }) => rest);

                return {
                  id: d.id,
                  authorId: String(v.authorId),
                  authorName: String(v.authorName),
                  authorHandle: String(v.authorHandle),
                  authorInitials: String(v.authorInitials),
                  authorPlan: v.authorPlan || 'pro',
                  type: v.type || 'Treino',
                  title: String(v.title),
                  detail: String(v.detail),
                  metricText: String(v.metricText),
                  likes: Number(v.likesCount || 0),
                  likedByMe: Boolean(likeSnap?.exists()),
                  timestamp: formatTsRelative(v.createdAt),
                  comments,
                  _ms: tsMillis(v.createdAt),
                };
              })
            );

            hydrated.sort(
              (a: CommunityPost & { _ms?: number }, b: CommunityPost & { _ms?: number }) =>
                (b._ms || 0) - (a._ms || 0)
            );
            cbRef.current.onHydrateCommunityPosts(
              hydrated.map((item) => {
                const copy = { ...item } as CommunityPost & { _ms?: number };
                delete copy._ms;
                return copy;
              })
            );
          } catch (err) {
            console.error('Erro ao hidratar posts da comunidade:', err);
          }
        })();
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'communityPosts');
      }
    );

    const chatQuery = query(
      collection(db, 'communityChat'),
      where('visibility', '==', 'community'),
      limit(50)
    );
    const unsubChat = onSnapshot(
      chatQuery,
      (snapshot) => {
        const msgs = snapshot.docs
          .map((d) => {
            const v = d.data();
            return {
              id: d.id,
              authorId: String(v.authorId),
              authorName: String(v.authorName),
              authorHandle: String(v.authorHandle),
              authorInitials: String(v.authorInitials),
              authorPlan: v.authorPlan || 'pro',
              text: String(v.text),
              time: formatTsTime(v.createdAt),
              isMe: v.authorId === uid,
              _ms: tsMillis(v.createdAt),
            };
          })
          .sort((a, b) => a._ms - b._ms)
          .map(({ _ms: _, ...rest }) => rest);

        cbRef.current.onHydrateCommunityChat(msgs);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'communityChat');
      }
    );

    const athletesQuery = query(
      collection(db, 'athletes'),
      where('visibility', '==', 'community'),
      limit(40)
    );
    const unsubAthletes = onSnapshot(
      athletesQuery,
      (snapshot) => {
        const list: FriendAthlete[] = snapshot.docs
          .filter((d) => d.id !== uid)
          .map((d) => {
            const v = d.data();
            return {
              id: d.id,
              name: String(v.name),
              handle: String(v.handle),
              initials: String(v.initials),
              focus: String(v.focus),
              streakDays: Number(v.streakDays || 0),
              weeklySessions: 4,
              latestPR: String(v.latestPR || 'Em consultoria'),
              following: followingSetRef.current.has(d.id),
            };
          });
        cbRef.current.onHydrateCloudAthletes(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'athletes');
      }
    );

    return () => {
      unsubPosts();
      unsubChat();
      unsubAthletes();
    };
  }, [authReady, uid, isCloudVerified]);

  // --- Cloud Mutations ---
  const updateCloudProfile = useCallback(
    async (
      nextFields: Partial<UserProfile> & { weeklyRunGoalKm?: number },
      fullFallback: UserProfile
    ) => {
      if (!uid || !isCloudVerified) return;
      const merged = { ...fullFallback, ...nextFields };
      const payload: Record<string, unknown> = {
        name: clampStr(merged.name, 60),
        handle: sanitizeHandle(merged.handle, merged.name),
        initials: clampStr(merged.initials || computeInitials(merged.name), 4),
        goal: merged.goal,
        level: merged.level,
        plan: merged.plan,
        watchWaitlist: Boolean(merged.watchWaitlist),
        updatedAt: serverTimestamp(),
      };
      if (merged.email) payload.email = merged.email.slice(0, 120);
      if (merged.cref !== undefined) payload.cref = clampStr(merged.cref, 30, '');
      if (merged.specialty !== undefined)
        payload.specialty = clampStr(merged.specialty, 60, '');
      if (merged.stripeCustomerId)
        payload.stripeCustomerId = merged.stripeCustomerId.slice(0, 80);
      if (merged.stripeSubscriptionId)
        payload.stripeSubscriptionId = merged.stripeSubscriptionId.slice(0, 80);
      if (merged.subscriptionStatus)
        payload.subscriptionStatus = merged.subscriptionStatus.slice(0, 30);
      if (typeof nextFields.weeklyRunGoalKm === 'number') {
        payload.weeklyRunGoalKm = Math.max(1, Math.min(250, nextFields.weeklyRunGoalKm));
      }

      try {
        await updateDoc(doc(db, 'users', uid), payload);
        await updateDoc(doc(db, 'athletes', uid), {
          name: payload.name,
          handle: payload.handle,
          initials: payload.initials,
          plan: payload.plan,
          focus: (merged.specialty || merged.goal).slice(0, 60),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [uid, isCloudVerified]
  );

  const upsertCloudStudent = useCallback(
    async (student: StudentClient, isCreate = false) => {
      if (!uid || !isCloudVerified) return;
      const id = sanitizeId(student.id);
      try {
        if (isCreate) {
          await setDoc(doc(db, 'users', uid, 'students', id), {
            ownerId: uid,
            name: clampStr(student.name, 60),
            initials: clampStr(student.initials || computeInitials(student.name), 4),
            goal: student.goal,
            level: student.level,
            age: Math.max(12, Math.min(100, student.age)),
            weightKg: Math.max(30, Math.min(250, student.weightKg)),
            heightCm: Math.max(120, Math.min(230, student.heightCm)),
            weeklyRunGoalKm: Math.max(1, Math.min(250, student.weeklyRunGoalKm)),
            best5kMinutes: Math.max(12, Math.min(90, student.best5kMinutes)),
            ...(student.restrictions
              ? { restrictions: clampStr(student.restrictions, 240) }
              : {}),
            status: student.status,
            streakDays: Math.max(0, Math.min(10000, student.streakDays)),
            lastCheckInDate: student.lastCheckInDate || null,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'users', uid, 'students', id), {
            name: clampStr(student.name, 60),
            initials: clampStr(student.initials || computeInitials(student.name), 4),
            goal: student.goal,
            level: student.level,
            age: Math.max(12, Math.min(100, student.age)),
            weightKg: Math.max(30, Math.min(250, student.weightKg)),
            heightCm: Math.max(120, Math.min(230, student.heightCm)),
            weeklyRunGoalKm: Math.max(1, Math.min(250, student.weeklyRunGoalKm)),
            best5kMinutes: Math.max(12, Math.min(90, student.best5kMinutes)),
            restrictions: student.restrictions ? clampStr(student.restrictions, 240) : '',
            status: student.status,
            streakDays: Math.max(0, Math.min(10000, student.streakDays)),
            lastCheckInDate: student.lastCheckInDate || null,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          isCreate ? OperationType.CREATE : OperationType.UPDATE,
          `users/${uid}/students/${id}`
        );
      }
    },
    [uid, isCloudVerified]
  );

  const deleteCloudStudent = useCallback(
    async (studentId: string) => {
      if (!uid || !isCloudVerified) return;
      const id = sanitizeId(studentId);
      try {
        await deleteDoc(doc(db, 'users', uid, 'students', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/students/${id}`);
      }
    },
    [uid, isCloudVerified]
  );

  const upsertCloudWorkoutPlan = useCallback(
    async (plan: WorkoutPlan, isCreate = false) => {
      if (!uid || !isCloudVerified) return;
      const id = sanitizeId(plan.id);
      try {
        if (isCreate) {
          await setDoc(doc(db, 'users', uid, 'workoutPlans', id), {
            ownerId: uid,
            studentId: sanitizeId(plan.studentId),
            title: clampStr(plan.title, 80),
            focus: clampStr(plan.focus, 80),
            daySchedule: clampStr(plan.daySchedule, 60),
            items: sanitizePlanItems(plan.items),
            ...(plan.runPrescription
              ? { runPrescription: clampStr(plan.runPrescription, 240) }
              : {}),
            ...(plan.notes ? { notes: clampStr(plan.notes, 240) } : {}),
            updatedDate: plan.updatedDate,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'users', uid, 'workoutPlans', id), {
            title: clampStr(plan.title, 80),
            focus: clampStr(plan.focus, 80),
            daySchedule: clampStr(plan.daySchedule, 60),
            items: sanitizePlanItems(plan.items),
            runPrescription: plan.runPrescription
              ? clampStr(plan.runPrescription, 240)
              : '',
            notes: plan.notes ? clampStr(plan.notes, 240) : '',
            updatedDate: plan.updatedDate,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          isCreate ? OperationType.CREATE : OperationType.UPDATE,
          `users/${uid}/workoutPlans/${id}`
        );
      }
    },
    [uid, isCloudVerified]
  );

  const deleteCloudWorkoutPlan = useCallback(
    async (planId: string) => {
      if (!uid || !isCloudVerified) return;
      const id = sanitizeId(planId);
      try {
        await deleteDoc(doc(db, 'users', uid, 'workoutPlans', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/workoutPlans/${id}`);
      }
    },
    [uid, isCloudVerified]
  );

  const addCloudExercise = useCallback(
    async (ex: Exercise) => {
      if (!uid || !isCloudVerified) return;
      const id = sanitizeId(ex.id);
      try {
        await setDoc(doc(db, 'users', uid, 'exercises', id), {
          ownerId: uid,
          name: clampStr(ex.name, 80),
          category: ex.category,
          muscleGroup: clampStr(ex.muscleGroup, 80),
          equipment: clampStr(ex.equipment, 60),
          difficulty: ex.difficulty,
          setsRecommended: clampStr(ex.setsRecommended, 60),
          cues: (ex.cues.length > 0 ? ex.cues : ['Controle o movimento'])
            .slice(0, 10)
            .map((c) => clampStr(c, 240)),
          mistakes: (ex.mistakes.length > 0 ? ex.mistakes : ['Evite compensar com impulso'])
            .slice(0, 10)
            .map((m) => clampStr(m, 240)),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}/exercises/${id}`);
      }
    },
    [uid, isCloudVerified]
  );

  const addCloudLoad = useCallback(
    async (entry: LoadEntry) => {
      if (!uid || !isCloudVerified) return;
      const id = sanitizeId(entry.id);
      try {
        await setDoc(doc(db, 'users', uid, 'loads', id), {
          ownerId: uid,
          ...(entry.studentId ? { studentId: sanitizeId(entry.studentId) } : {}),
          exerciseId: sanitizeId(entry.exerciseId),
          exerciseName: clampStr(entry.exerciseName, 80),
          weightKg: Math.max(0.5, Math.min(600, entry.weightKg)),
          reps: Math.max(1, Math.min(200, entry.reps)),
          sets: Math.max(1, Math.min(50, entry.sets)),
          rpe: Math.max(1, Math.min(10, entry.rpe)),
          ...(entry.notes ? { notes: clampStr(entry.notes, 160) } : {}),
          date: entry.date,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}/loads/${id}`);
      }
    },
    [uid, isCloudVerified]
  );

  const deleteCloudLoad = useCallback(
    async (loadId: string) => {
      if (!uid || !isCloudVerified) return;
      const id = sanitizeId(loadId);
      try {
        await deleteDoc(doc(db, 'users', uid, 'loads', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/loads/${id}`);
      }
    },
    [uid, isCloudVerified]
  );

  const addCloudRun = useCallback(
    async (entry: RunEntry) => {
      if (!uid || !isCloudVerified) return;
      const id = sanitizeId(entry.id);
      try {
        await setDoc(doc(db, 'users', uid, 'runs', id), {
          ownerId: uid,
          ...(entry.studentId ? { studentId: sanitizeId(entry.studentId) } : {}),
          type: entry.type,
          distanceKm: Math.max(0.1, Math.min(250, entry.distanceKm)),
          durationMin: Math.max(1, Math.min(1440, entry.durationMin)),
          terrain: entry.terrain,
          rpe: Math.max(1, Math.min(10, entry.rpe)),
          ...(entry.notes ? { notes: clampStr(entry.notes, 160) } : {}),
          date: entry.date,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}/runs/${id}`);
      }
    },
    [uid, isCloudVerified]
  );

  const deleteCloudRun = useCallback(
    async (runId: string) => {
      if (!uid || !isCloudVerified) return;
      const id = sanitizeId(runId);
      try {
        await deleteDoc(doc(db, 'users', uid, 'runs', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/runs/${id}`);
      }
    },
    [uid, isCloudVerified]
  );

  const upsertCloudChallenge = useCallback(
    async (ch: ConsistencyChallenge, isCreate = false) => {
      if (!uid || !isCloudVerified) return;
      const id = sanitizeId(ch.id);
      try {
        if (isCreate) {
          await setDoc(doc(db, 'users', uid, 'challenges', id), {
            ownerId: uid,
            title: clampStr(ch.title, 80),
            subtitle: clampStr(ch.subtitle, 160),
            category: clampStr(ch.category, 40),
            targetDays: Math.max(1, Math.min(365, ch.targetDays)),
            completedDays: Math.max(0, Math.min(365, ch.completedDays)),
            lastCheckInDate: ch.lastCheckInDate || null,
            participants: Math.max(1, Math.min(1000000, ch.participants)),
            rewardBadge: clampStr(ch.rewardBadge, 60),
            joined: Boolean(ch.joined),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'users', uid, 'challenges', id), {
            completedDays: Math.max(0, Math.min(365, ch.completedDays)),
            lastCheckInDate: ch.lastCheckInDate || null,
            joined: Boolean(ch.joined),
            participants: Math.max(1, Math.min(1000000, ch.participants)),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          isCreate ? OperationType.CREATE : OperationType.UPDATE,
          `users/${uid}/challenges/${id}`
        );
      }
    },
    [uid, isCloudVerified]
  );

  const addCloudCoachMessage = useCallback(
    async (msg: CoachChatMessage) => {
      if (!uid || !isCloudVerified) return;
      const id = sanitizeId(msg.id);
      try {
        await setDoc(doc(db, 'users', uid, 'coachMessages', id), {
          ownerId: uid,
          role: msg.role,
          content: clampStr(msg.content, 6000),
          timestamp: clampStr(msg.timestamp, 20),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}/coachMessages/${id}`);
      }
    },
    [uid, isCloudVerified]
  );

  const createCloudPost = useCallback(
    async (
      postInput: {
        type: CommunityPost['type'];
        title: string;
        detail: string;
        metricText: string;
      },
      profile: UserProfile
    ) => {
      if (!uid || !isCloudVerified) return;
      const postId = makeOrderedDocId('post');
      try {
        await setDoc(doc(db, 'communityPosts', postId), {
          authorId: uid,
          authorName: clampStr(profile.name, 60),
          authorHandle: sanitizeHandle(profile.handle, profile.name),
          authorInitials: clampStr(profile.initials || computeInitials(profile.name), 4),
          authorPlan: profile.plan,
          type: postInput.type,
          title: clampStr(postInput.title, 100),
          detail: clampStr(postInput.detail, 300),
          metricText: clampStr(postInput.metricText, 60),
          likesCount: 0,
          visibility: 'community',
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `communityPosts/${postId}`);
      }
    },
    [uid, isCloudVerified]
  );

  const toggleCloudPostLike = useCallback(
    async (postId: string, currentlyLiked: boolean) => {
      if (!uid || !isCloudVerified) return;
      const safePostId = sanitizeId(postId);
      const postRef = doc(db, 'communityPosts', safePostId);
      const likeRef = doc(db, 'communityPosts', safePostId, 'likes', uid);
      const batch = writeBatch(db);

      if (currentlyLiked) {
        batch.delete(likeRef);
        batch.update(postRef, { likesCount: increment(-1) });
      } else {
        batch.set(likeRef, { uid, createdAt: serverTimestamp() });
        batch.update(postRef, { likesCount: increment(1) });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.WRITE,
          `communityPosts/${safePostId}/likes/${uid}`
        );
      }
    },
    [uid, isCloudVerified]
  );

  const addCloudComment = useCallback(
    async (postId: string, text: string, profile: UserProfile) => {
      if (!uid || !isCloudVerified) return;
      const safePostId = sanitizeId(postId);
      const commentId = makeOrderedDocId('cm');
      try {
        await setDoc(doc(db, 'communityPosts', safePostId, 'comments', commentId), {
          authorId: uid,
          authorName: clampStr(profile.name, 60),
          text: clampStr(text, 200),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `communityPosts/${safePostId}/comments/${commentId}`
        );
      }
    },
    [uid, isCloudVerified]
  );

  const toggleCloudFollow = useCallback(
    async (friendId: string, currentlyFollowing: boolean) => {
      if (!uid || !isCloudVerified) return;
      const safeFriendId = sanitizeId(friendId);
      const ref = doc(db, 'users', uid, 'following', safeFriendId);
      try {
        if (currentlyFollowing) {
          await deleteDoc(ref);
          setFollowingIds((prev) => {
            const next = new Set(prev);
            next.delete(safeFriendId);
            return next;
          });
        } else {
          await setDoc(ref, {
            ownerId: uid,
            friendUid: safeFriendId,
            createdAt: serverTimestamp(),
          });
          setFollowingIds((prev) => new Set(prev).add(safeFriendId));
        }
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.WRITE,
          `users/${uid}/following/${safeFriendId}`
        );
      }
    },
    [uid, isCloudVerified]
  );

  const sendCloudChatMessage = useCallback(
    async (text: string, profile: UserProfile) => {
      if (!uid || !isCloudVerified) return;
      const msgId = makeOrderedDocId('chat');
      try {
        await setDoc(doc(db, 'communityChat', msgId), {
          authorId: uid,
          authorName: clampStr(profile.name, 60),
          authorHandle: sanitizeHandle(profile.handle, profile.name),
          authorInitials: clampStr(profile.initials || computeInitials(profile.name), 4),
          authorPlan: profile.plan,
          text: clampStr(text, 400),
          visibility: 'community',
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `communityChat/${msgId}`);
      }
    },
    [uid, isCloudVerified]
  );

  const getIdToken = useCallback(async () => {
    if (!firebaseUser) return null;
    return firebaseUser.getIdToken();
  }, [firebaseUser]);

  return {
    authReady,
    firebaseUser,
    isCloudAuthenticated: isCloudVerified,
    cloudLoading,
    followingIds,
    getIdToken,
    updateCloudProfile,
    upsertCloudStudent,
    deleteCloudStudent,
    upsertCloudWorkoutPlan,
    deleteCloudWorkoutPlan,
    addCloudExercise,
    addCloudLoad,
    deleteCloudLoad,
    addCloudRun,
    deleteCloudRun,
    upsertCloudChallenge,
    addCloudCoachMessage,
    createCloudPost,
    toggleCloudPostLike,
    addCloudComment,
    toggleCloudFollow,
    sendCloudChatMessage,
  };
}

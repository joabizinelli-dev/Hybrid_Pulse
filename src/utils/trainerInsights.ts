import {
  LoadEntry,
  RunEntry,
  StudentClient,
  UserProfile,
  WorkoutPlan,
} from '../types';

export interface LoadProgressionSuggestion {
  exerciseId: string;
  exerciseName: string;
  studentId?: string;
  latestWeightKg: number;
  latestReps: number;
  latestSets: number;
  latestRpe: number;
  latestDate: string;
  latestE1RM: number;
  e1rmDeltaKg: number;
  action: 'increase' | 'maintain' | 'deload';
  suggestedWeightKg: number;
  deltaLabel: string;
  reason: string;
  sessionsCount: number;
}

export interface AttentionRadarAlert {
  student: StudentClient;
  severity: 'high' | 'medium';
  primaryReason: string;
  reasons: string[];
  daysWithoutCheckIn: number | null;
  latestHighRpe: number | null;
  plansCount: number;
  whatsappMessage: string;
}

export interface MonthlyReportExerciseHighlight {
  exerciseId: string;
  exerciseName: string;
  latestWeightKg: number;
  latestReps: number;
  est1RM: number;
  deltaKg: number;
  sessionsCount: number;
}

export interface MonthlyReportData {
  periodLabel: string;
  studentName: string;
  goal: string;
  level: string;
  streakDays: number;
  activePlansCount: number;
  loadSessionsCount: number;
  totalTonnageKg: number;
  exerciseHighlights: MonthlyReportExerciseHighlight[];
  runsCount: number;
  totalRunKm: number;
  bestPaceStr: string | null;
  weeklyRunGoalKm: number;
  adherenceLabel: string;
  coachHighlight: string;
}

export function calculateE1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0) return 0;
  if (reps <= 1) return Math.round(weightKg);
  return Math.round(weightKg * (1 + reps / 30));
}

function roundToHalfOrOne(value: number): number {
  return Math.round(value * 2) / 2;
}

function formatPaceCompact(distanceKm: number, durationMin: number): string {
  if (distanceKm <= 0 || durationMin <= 0) return '—';
  const paceMin = durationMin / distanceKm;
  const mins = Math.floor(paceMin);
  const secs = Math.round((paceMin - mins) * 60);
  const adjMins = secs === 60 ? mins + 1 : mins;
  const adjSecs = secs === 60 ? 0 : secs;
  return `${adjMins}:${adjSecs.toString().padStart(2, '0')}`;
}

export function getLoadProgressionSuggestions(
  loads: LoadEntry[],
  studentId?: string
): LoadProgressionSuggestion[] {
  const filtered = studentId
    ? loads.filter((l) => l.studentId === studentId || !l.studentId)
    : loads;

  const grouped = new Map<string, LoadEntry[]>();
  filtered.forEach((entry) => {
    const key = `${entry.studentId || 'self'}::${entry.exerciseId}`;
    const list = grouped.get(key) || [];
    list.push(entry);
    grouped.set(key, list);
  });

  const suggestions: LoadProgressionSuggestion[] = [];

  grouped.forEach((entries) => {
    const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
    const first = sorted[0];
    const latest = sorted[sorted.length - 1];
    const latestE1RM = calculateE1RM(latest.weightKg, latest.reps);
    const firstE1RM = calculateE1RM(first.weightKg, first.reps);
    const e1rmDeltaKg = latestE1RM - firstE1RM;

    let action: LoadProgressionSuggestion['action'] = 'maintain';
    let suggestedWeightKg = latest.weightKg;
    let deltaLabel = 'Manter carga';
    let reason = '';

    if (latest.rpe >= 9.5) {
      action = 'deload';
      suggestedWeightKg = Math.max(4, Math.round((latest.weightKg * 0.9) / 2) * 2);
      const diff = roundToHalfOrOne(suggestedWeightKg - latest.weightKg);
      deltaLabel = `${diff} kg (-10%)`;
      reason = `RPE ${latest.rpe} na última sessão indica fadiga alta. Recomendado deload técnico para consolidar técnica e recuperar SNC.`;
    } else if (latest.rpe <= 8) {
      action = 'increase';
      const step = latest.weightKg >= 60 ? 2.5 : 2;
      suggestedWeightKg = roundToHalfOrOne(latest.weightKg + step);
      deltaLabel = `+${step} kg`;
      reason = `RPE ${latest.rpe} controlado (${latest.sets}×${latest.reps}). Margem segura para microcarga de +${step} kg na próxima sessão.`;
    } else if (latest.reps >= 8 && latest.rpe <= 8.5) {
      action = 'increase';
      const step = 2;
      suggestedWeightKg = roundToHalfOrOne(latest.weightKg + step);
      deltaLabel = `+${step} kg`;
      reason = `Completou ${latest.reps} repetições com RPE ${latest.rpe}. Pronto para progredir +${step} kg mantendo faixa de 6–8 reps.`;
    } else {
      action = 'maintain';
      suggestedWeightKg = latest.weightKg;
      deltaLabel = 'Consolidar reps';
      reason = `RPE ${latest.rpe} elevado na última série. Mantenha ${latest.weightKg} kg e busque +1 repetição limpa antes de subir peso.`;
    }

    suggestions.push({
      exerciseId: latest.exerciseId,
      exerciseName: latest.exerciseName,
      studentId: latest.studentId,
      latestWeightKg: latest.weightKg,
      latestReps: latest.reps,
      latestSets: latest.sets,
      latestRpe: latest.rpe,
      latestDate: latest.date,
      latestE1RM,
      e1rmDeltaKg,
      action,
      suggestedWeightKg,
      deltaLabel,
      reason,
      sessionsCount: sorted.length,
    });
  });

  return suggestions.sort((a, b) => {
    const priority = { increase: 0, deload: 1, maintain: 2 };
    if (priority[a.action] !== priority[b.action]) {
      return priority[a.action] - priority[b.action];
    }
    return b.latestDate.localeCompare(a.latestDate);
  });
}

function diffDaysBetweenIso(fromIso: string, toIso: string): number {
  const from = new Date(`${fromIso}T00:00:00Z`).getTime();
  const to = new Date(`${toIso}T00:00:00Z`).getTime();
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.max(0, Math.round((to - from) / (1000 * 60 * 60 * 24)));
}

export function buildRescueWhatsAppMessage(
  student: StudentClient,
  reason: string,
  trainerName: string
): string {
  const firstName = student.name.split(' ')[0];
  if (student.restrictions) {
    return `Fala ${firstName}! Tudo bem? Vi aqui no nosso acompanhamento que seu último check-in foi há alguns dias (${reason.toLowerCase()}). Como está seu conforto considerando "${student.restrictions}"? Se quiser, já ajusto a ficha de hoje pra 30 min mais leve pra mantermos o ritmo sem dor. — ${trainerName}`;
  }
  return `Fala ${firstName}! Tudo certo por aí? Notei que faz alguns dias desde seu último check-in (${reason.toLowerCase()}). Se a semana estiver corrida, me avisa que adapto seu treino pra uma versão express de 30 min pra você não perder a sequência de ${student.streakDays} dias. Bora retomar hoje? — ${trainerName}`;
}

export function getAttentionRadarAlerts(
  students: StudentClient[],
  loads: LoadEntry[],
  runs: RunEntry[],
  workoutPlans: WorkoutPlan[],
  todayIso: string,
  trainerName: string
): AttentionRadarAlert[] {
  const alerts: AttentionRadarAlert[] = [];

  students.forEach((student) => {
    const reasons: string[] = [];
    const daysWithoutCheckIn = student.lastCheckInDate
      ? diffDaysBetweenIso(student.lastCheckInDate, todayIso)
      : null;

    const studentPlans = workoutPlans.filter((wp) => wp.studentId === student.id);
    const studentLoads = loads.filter((l) => l.studentId === student.id);
    const studentRuns = runs.filter((r) => r.studentId === student.id);

    const highRpeLoad = [...studentLoads]
      .sort((a, b) => b.date.localeCompare(a.date))
      .find((l) => l.rpe >= 9.5);
    const highRpeRun = [...studentRuns]
      .sort((a, b) => b.date.localeCompare(a.date))
      .find((r) => r.rpe >= 9.5);

    const latestHighRpe = Math.max(highRpeLoad?.rpe ?? 0, highRpeRun?.rpe ?? 0) || null;

    if (student.status === 'Atenção') {
      reasons.push('Marcado em Atenção no acompanhamento');
    }

    if (student.status !== 'Pausa') {
      if (daysWithoutCheckIn === null) {
        reasons.push('Nenhum check-in registrado ainda');
      } else if (daysWithoutCheckIn >= 4) {
        reasons.push(`${daysWithoutCheckIn} dias sem check-in`);
      }

      if (studentPlans.length === 0) {
        reasons.push('Sem ficha prescrita ativa');
      }
    }

    if (latestHighRpe !== null && latestHighRpe >= 9.5) {
      reasons.push(`Esforço máximo recente (RPE ${latestHighRpe}) — checar recuperação`);
    }

    if (reasons.length === 0) return;

    const severity: 'high' | 'medium' =
      student.status === 'Atenção' ||
      (daysWithoutCheckIn !== null && daysWithoutCheckIn >= 5) ||
      studentPlans.length === 0
        ? 'high'
        : 'medium';

    const primaryReason = reasons[0];
    alerts.push({
      student,
      severity,
      primaryReason,
      reasons,
      daysWithoutCheckIn,
      latestHighRpe,
      plansCount: studentPlans.length,
      whatsappMessage: buildRescueWhatsAppMessage(student, primaryReason, trainerName),
    });
  });

  return alerts.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'high' ? -1 : 1;
    return (b.daysWithoutCheckIn ?? 99) - (a.daysWithoutCheckIn ?? 99);
  });
}

export function buildMonthlyReportData(
  student: StudentClient,
  workoutPlans: WorkoutPlan[],
  loads: LoadEntry[],
  runs: RunEntry[]
): MonthlyReportData {
  const now = new Date();
  const monthNames = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ];
  const periodLabel = `${monthNames[now.getMonth()]}/${now.getFullYear()}`;

  const totalTonnageKg = loads.reduce(
    (sum, entry) => sum + entry.weightKg * entry.reps * entry.sets,
    0
  );

  const byExercise = new Map<string, LoadEntry[]>();
  loads.forEach((entry) => {
    const arr = byExercise.get(entry.exerciseId) || [];
    arr.push(entry);
    byExercise.set(entry.exerciseId, arr);
  });

  const exerciseHighlights: MonthlyReportExerciseHighlight[] = [];
  byExercise.forEach((entries, exerciseId) => {
    const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
    const first = sorted[0];
    const latest = sorted[sorted.length - 1];
    exerciseHighlights.push({
      exerciseId,
      exerciseName: latest.exerciseName,
      latestWeightKg: latest.weightKg,
      latestReps: latest.reps,
      est1RM: calculateE1RM(latest.weightKg, latest.reps),
      deltaKg: roundToHalfOrOne(latest.weightKg - first.weightKg),
      sessionsCount: sorted.length,
    });
  });

  exerciseHighlights.sort((a, b) => b.est1RM - a.est1RM);

  const totalRunKm = runs.reduce((sum, r) => sum + r.distanceKm, 0);
  const bestRun = runs.reduce<RunEntry | null>((best, curr) => {
    if (!best) return curr;
    return curr.durationMin / curr.distanceKm < best.durationMin / best.distanceKm
      ? curr
      : best;
  }, null);
  const bestPaceStr = bestRun
    ? formatPaceCompact(bestRun.distanceKm, bestRun.durationMin)
    : null;

  const adherenceLabel =
    student.streakDays >= 21
      ? 'Excelente consistência'
      : student.streakDays >= 10
        ? 'Boa aderência semanal'
        : 'Fase de retomada e ajuste';

  const topHighlight = exerciseHighlights[0];
  let coachHighlight = `Sequência atual de ${student.streakDays} dias com ${workoutPlans.length} ficha(s) ativa(s).`;
  if (topHighlight && topHighlight.deltaKg > 0) {
    coachHighlight = `Destaque em ${topHighlight.exerciseName}: +${topHighlight.deltaKg} kg no ciclo (1RM est. ${topHighlight.est1RM} kg).`;
  } else if (bestPaceStr && totalRunKm > 0) {
    coachHighlight = `${totalRunKm.toFixed(1)} km acumulados com melhor pace de ${bestPaceStr}/km.`;
  }

  return {
    periodLabel,
    studentName: student.name,
    goal: student.goal,
    level: student.level,
    streakDays: student.streakDays,
    activePlansCount: workoutPlans.length,
    loadSessionsCount: loads.length,
    totalTonnageKg,
    exerciseHighlights: exerciseHighlights.slice(0, 4),
    runsCount: runs.length,
    totalRunKm,
    bestPaceStr,
    weeklyRunGoalKm: student.weeklyRunGoalKm,
    adherenceLabel,
    coachHighlight,
  };
}

export function formatMonthlyReportWhatsApp(
  report: MonthlyReportData,
  trainerProfile: Pick<UserProfile, 'name' | 'cref'>,
  isTrainerMode: boolean
): string {
  const lines: string[] = [
    `*Relatório de Evolução — ${report.periodLabel}*`,
    `${isTrainerMode ? 'Aluno(a)' : 'Atleta'}: *${report.studentName}*`,
    `Objetivo: ${report.goal} (${report.level})`,
    '',
    '*Resumo de Consistência & Volume*',
    `• Sequência ativa: ${report.streakDays} dias (${report.adherenceLabel})`,
    `• Sessões de força registradas: ${report.loadSessionsCount} (${(report.totalTonnageKg / 1000).toFixed(1)} ton totais)`,
    `• Corridas acumuladas: ${report.runsCount} treinos · ${report.totalRunKm.toFixed(1)} km${
      report.bestPaceStr ? ` (melhor pace: ${report.bestPaceStr}/km)` : ''
    }`,
  ];

  if (report.exerciseHighlights.length > 0) {
    lines.push('', '*Destaques de Força & 1RM Estimado*');
    report.exerciseHighlights.forEach((ex) => {
      const deltaText =
        ex.deltaKg > 0
          ? ` (+${ex.deltaKg} kg)`
          : ex.deltaKg < 0
            ? ` (${ex.deltaKg} kg)`
            : '';
      lines.push(
        `• *${ex.exerciseName}*: ${ex.latestWeightKg} kg × ${ex.latestReps} reps${deltaText} · 1RM est. ${ex.est1RM} kg`
      );
    });
  }

  lines.push('', `*Conclusão Técnica:* ${report.coachHighlight}`);
  if (isTrainerMode) {
    lines.push(
      `— ${trainerProfile.name}${trainerProfile.cref ? ` (${trainerProfile.cref})` : ''} · Hybrid Pulse`
    );
  } else {
    lines.push('— Gerado no Hybrid Pulse');
  }

  return lines.join('\n');
}

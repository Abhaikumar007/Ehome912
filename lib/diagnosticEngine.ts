import { DiagnosticQuestion, DiagnosticTestBlueprint, OptionKey } from '../constants/diagnosticPilotData';

export type ConfidenceLevel = 'guess' | 'unsure' | 'sure';

export type PostTestTag =
  | 'never_studied'
  | 'forgot_formula'
  | 'stuck_halfway'
  | 'misread_rushed';

export interface QuestionVisit {
  enteredMs: number;
  firstClickMs: number | null;
  leftMs: number;
  activeDurationMs: number;
}

export interface AnswerChange {
  option: OptionKey;
  timestampMs: number;
}

export interface QuestionAttemptLog {
  questionId: string;
  number: number;
  subTopic: string;
  difficulty: string;
  role: string;
  expectedTimeSec: number;
  studentMarkedStudied: boolean;
  visits: QuestionVisit[];
  totalActiveMs: number;
  answerHistory: AnswerChange[];
  finalOption: OptionKey | null;
  markedForReview: boolean;
  confidence: ConfidenceLevel | null;
  correctOption: OptionKey;
  isCorrect: boolean;
  certaintyPoints: number;
  misconceptionLabel: string | null;
  postTestTag: PostTestTag | null;
  appLeavesDuringQuestion: number;
}

export interface BehavioralFactor {
  id: string;
  title: string;
  severity: 'high' | 'medium' | 'low';
  recoverableMarks: number;
  summary: string;
  questionNumbers: number[];
}

export interface DiagnosticReport {
  testId: string;
  chapter: string;
  completedAtIso: string;
  totalQuestions: number;
  rawScore: number;
  certaintyScore: number;
  maxCertaintyScore: number;
  totalActiveSec: number;
  totalAppLeaves: number;
  recoverableMarks: number;
  factors: BehavioralFactor[];
  misconceptions: {
    questionNumber: number;
    subTopic: string;
    chosenOption: OptionKey;
    correctOption: OptionKey;
    confidence: ConfidenceLevel | null;
    label: string;
  }[];
  subTopicStats: {
    subTopic: string;
    studied: boolean;
    correct: number;
    total: number;
    avgSec: number;
  }[];
  attempts: QuestionAttemptLog[];
}

export function computeCertaintyPoints(isCorrect: boolean, confidence: ConfidenceLevel | null): number {
  if (!confidence) return isCorrect ? 1 : 0;
  if (confidence === 'sure') return isCorrect ? 3 : -2;
  if (confidence === 'unsure') return isCorrect ? 2 : 0;
  return isCorrect ? 1 : 0;
}

/**
 * Picks the top 3 to 5 highest-anomaly questions for the 60-second post-test debrief.
 */
export function selectAnomalyQuestions(
  attempts: QuestionAttemptLog[],
  maxCount = 5
): QuestionAttemptLog[] {
  const scored = attempts.map((a) => {
    let anomalyScore = 0;
    const totalSec = a.totalActiveMs / 1000;
    const hadRightBeforeWrong =
      !a.isCorrect && a.answerHistory.some((h) => h.option === a.correctOption);

    if (hadRightBeforeWrong) anomalyScore += 50;
    if (!a.isCorrect && a.confidence === 'sure') anomalyScore += 45;
    if (!a.isCorrect && (a.difficulty === 'Easy' || a.role === 'Prerequisite Probe')) {
      anomalyScore += 40;
    }
    if (totalSec > a.expectedTimeSec * 1.8) anomalyScore += 35;
    if (!a.isCorrect && !a.studentMarkedStudied && totalSec > 60) anomalyScore += 30;
    if (!a.isCorrect) anomalyScore += 15;
    // Slight tie-breaker toward longest time spent
    anomalyScore += Math.min(20, totalSec / 10);

    return { attempt: a, anomalyScore };
  });

  const nonZero = scored
    .filter((s) => s.anomalyScore >= 20)
    .sort((a, b) => b.anomalyScore - a.anomalyScore)
    .slice(0, maxCount)
    .map((s) => s.attempt);

  if (nonZero.length >= 3) return nonZero;
  return scored
    .sort((a, b) => b.anomalyScore - a.anomalyScore)
    .slice(0, Math.min(3, attempts.length))
    .map((s) => s.attempt);
}

/**
 * Deterministic behavioral + academic detector engine (runs locally, zero AI cost).
 */
export function buildDiagnosticReport(
  blueprint: DiagnosticTestBlueprint,
  attempts: QuestionAttemptLog[],
  totalAppLeaves: number
): DiagnosticReport {
  const rawScore = attempts.filter((a) => a.isCorrect).length;
  const certaintyScore = attempts.reduce((sum, a) => sum + a.certaintyPoints, 0);
  const maxCertaintyScore = blueprint.questions.length * 3;
  const totalActiveSec = Math.round(
    attempts.reduce((sum, a) => sum + a.totalActiveMs, 0) / 1000
  );

  const factors: BehavioralFactor[] = [];

  // Median active time per question for pacing baseline
  const times = attempts.map((a) => a.totalActiveMs / 1000).filter((t) => t > 2);
  const sortedTimes = [...times].sort((a, b) => a - b);
  const medianPaceSec =
    sortedTimes.length > 0
      ? sortedTimes[Math.floor(sortedTimes.length / 2)]
      : 45;

  // 1. Sunk-Cost Stumble: >2.2x expected time on a hard/trap item + final 25% rushed
  const trapOverruns = attempts.filter(
    (a) =>
      (a.difficulty === 'Hard' || a.role === 'Time Trap') &&
      a.totalActiveMs / 1000 > Math.max(a.expectedTimeSec * 1.6, 150)
  );
  const finalQuarterStart = Math.floor(attempts.length * 0.75);
  const finalQuarter = attempts.slice(finalQuarterStart);
  const rushedFinal = finalQuarter.filter(
    (a) => !a.isCorrect && a.totalActiveMs / 1000 < Math.max(20, medianPaceSec * 0.55)
  );
  if (trapOverruns.length > 0 && rushedFinal.length > 0) {
    const trapNums = trapOverruns.map((a) => `Q${a.number}`).join(', ');
    const rushNums = rushedFinal.map((a) => `Q${a.number}`).join(', ');
    factors.push({
      id: 'sunk_cost_stumble',
      title: 'Sunk-Cost Stumble (Time Trap)',
      severity: 'high',
      recoverableMarks: rushedFinal.length,
      summary: `Long grind on ${trapNums} squeezed your pacing, causing rushed errors on easier end items (${rushNums}).`,
      questionNumbers: [...trapOverruns.map((a) => a.number), ...rushedFinal.map((a) => a.number)],
    });
  } else if (trapOverruns.length > 0) {
    factors.push({
      id: 'time_trap_sink',
      title: 'Time-Trap Over-Investment',
      severity: 'medium',
      recoverableMarks: trapOverruns.filter((a) => !a.isCorrect).length,
      summary: `Spent heavy time on hard trap item(s) (${trapOverruns.map((a) => `Q${a.number}`).join(', ')}) without skipping first.`,
      questionNumbers: trapOverruns.map((a) => a.number),
    });
  }

  // 2. Second-Guessing Regret: Correct option appeared earlier in answerHistory than wrong final
  const secondGuessed = attempts.filter(
    (a) =>
      !a.isCorrect &&
      a.answerHistory.some((h) => h.option === a.correctOption)
  );
  if (secondGuessed.length > 0) {
    factors.push({
      id: 'second_guessing_regret',
      title: 'Second-Guessing Regret',
      severity: secondGuessed.length >= 2 ? 'high' : 'medium',
      recoverableMarks: secondGuessed.length,
      summary: `You actually selected the right answer first on ${secondGuessed.map((a) => `Q${a.number}`).join(', ')} before switching to a wrong option.`,
      questionNumbers: secondGuessed.map((a) => a.number),
    });
  }

  // 3. Tilt Cascade: Missed an Easy item right after spending >2.5 min failing a Hard item
  const tiltItems: number[] = [];
  for (let i = 1; i < attempts.length; i++) {
    const prev = attempts[i - 1];
    const curr = attempts[i];
    if (
      !prev.isCorrect &&
      (prev.difficulty === 'Hard' || prev.role === 'Time Trap') &&
      prev.totalActiveMs / 1000 >= 120 &&
      !curr.isCorrect &&
      (curr.difficulty === 'Easy' || curr.difficulty === 'Easy-Medium')
    ) {
      tiltItems.push(curr.number);
    }
  }
  if (tiltItems.length > 0) {
    factors.push({
      id: 'tilt_cascade',
      title: 'Tilt Cascade',
      severity: 'medium',
      recoverableMarks: tiltItems.length,
      summary: `Missed manageable question(s) (${tiltItems.map((n) => `Q${n}`).join(', ')}) immediately after grinding on a hard problem.`,
      questionNumbers: tiltItems,
    });
  }

  // 4. Active Misconception: Wrong + Sure confidence + tagged distractor
  const activeMisconceptions = attempts.filter(
    (a) => !a.isCorrect && a.confidence === 'sure' && !!a.misconceptionLabel
  );
  if (activeMisconceptions.length > 0) {
    factors.push({
      id: 'active_misconception',
      title: 'Overconfident Misconception',
      severity: 'high',
      recoverableMarks: activeMisconceptions.length,
      summary: `Marked "Sure" on ${activeMisconceptions.length} wrong item(s) (${activeMisconceptions.map((a) => `Q${a.number}`).join(', ')}) — indicates a specific broken rule rather than a guess.`,
      questionNumbers: activeMisconceptions.map((a) => a.number),
    });
  }

  // 5. Unstudied Improvisation: Unchecked topic + >90s spent + wrong
  const unstudiedGrinds = attempts.filter(
    (a) => !a.studentMarkedStudied && !a.isCorrect && a.totalActiveMs / 1000 >= 75
  );
  if (unstudiedGrinds.length > 0) {
    factors.push({
      id: 'unstudied_improvisation',
      title: 'Unstudied Improvisation',
      severity: 'medium',
      recoverableMarks: 0,
      summary: `Spent 75s+ trying to derive unstudied topic(s) (${unstudiedGrinds.map((a) => `Q${a.number}`).join(', ')}) instead of skipping them first.`,
      questionNumbers: unstudiedGrinds.map((a) => a.number),
    });
  }

  // 6. Prerequisite Gap
  const missedPrereqs = attempts.filter(
    (a) => a.role === 'Prerequisite Probe' && !a.isCorrect
  );
  if (missedPrereqs.length > 0) {
    factors.push({
      id: 'prerequisite_gap',
      title: 'Prerequisite Foundation Gap',
      severity: missedPrereqs.length >= 2 ? 'high' : 'medium',
      recoverableMarks: missedPrereqs.length,
      summary: `Missed ${missedPrereqs.length} foundation probe(s) (${missedPrereqs.map((a) => `Q${a.number}`).join(', ')}) — quick revision of basics will unlock harder items.`,
      questionNumbers: missedPrereqs.map((a) => a.number),
    });
  }

  // Unique recoverable marks across behavioral fixes
  const recoverableSet = new Set<number>();
  factors.forEach((f) => {
    if (f.recoverableMarks > 0) {
      f.questionNumbers.forEach((n) => {
        const att = attempts.find((a) => a.number === n);
        if (att && !att.isCorrect) recoverableSet.add(n);
      });
    }
  });

  const misconceptions = attempts
    .filter((a) => !a.isCorrect && a.finalOption && a.misconceptionLabel)
    .map((a) => ({
      questionNumber: a.number,
      subTopic: a.subTopic,
      chosenOption: a.finalOption as OptionKey,
      correctOption: a.correctOption,
      confidence: a.confidence,
      label: a.misconceptionLabel as string,
    }));

  const subTopicStats = blueprint.subTopics.map((st) => {
    const items = attempts.filter((a) => a.subTopic === st);
    const correct = items.filter((a) => a.isCorrect).length;
    const avgSec =
      items.length > 0
        ? Math.round(items.reduce((s, a) => s + a.totalActiveMs, 0) / items.length / 1000)
        : 0;
    const studied = items.length > 0 ? items[0].studentMarkedStudied : false;
    return { subTopic: st, studied, correct, total: items.length, avgSec };
  });

  return {
    testId: blueprint.id,
    chapter: blueprint.chapter,
    completedAtIso: new Date().toISOString(),
    totalQuestions: blueprint.questions.length,
    rawScore,
    certaintyScore,
    maxCertaintyScore,
    totalActiveSec,
    totalAppLeaves,
    recoverableMarks: recoverableSet.size,
    factors,
    misconceptions,
    subTopicStats,
    attempts,
  };
}

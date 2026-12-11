import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  AppState,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import {
  DiagnosticTestBlueprint,
  OptionKey,
} from '../constants/diagnosticPilotData';
import {
  AnswerChange,
  ConfidenceLevel,
  DiagnosticReport,
  PostTestTag,
  QuestionAttemptLog,
  QuestionVisit,
  buildDiagnosticReport,
  computeCertaintyPoints,
  selectAnomalyQuestions,
} from '../lib/diagnosticEngine';

type QuizPhase = 'pretest' | 'quiz' | 'debrief' | 'report';

interface QuestionRuntimeState {
  selectedOption: OptionKey | null;
  confidence: ConfidenceLevel | null;
  markedForReview: boolean;
  answerHistory: AnswerChange[];
  visits: QuestionVisit[];
  appLeaves: number;
}

const POST_TEST_TAGS: { id: PostTestTag; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'never_studied', label: 'Never studied this topic', icon: 'book-outline' },
  { id: 'forgot_formula', label: 'Forgot formula or rule', icon: 'help-circle-outline' },
  { id: 'stuck_halfway', label: 'Got stuck halfway through', icon: 'git-branch-outline' },
  { id: 'misread_rushed', label: 'Misread or rushed', icon: 'flash-outline' },
];

interface Props {
  visible: boolean;
  blueprint: DiagnosticTestBlueprint;
  studentName?: string;
  studentRollNo?: string;
  onClose: () => void;
}

export function DiagnosticQuizModal({
  visible,
  blueprint,
  studentName,
  studentRollNo,
  onClose,
}: Props) {
  const [phase, setPhase] = useState<QuizPhase>('pretest');
  const [studiedTopics, setStudiedTopics] = useState<Record<string, boolean>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(blueprint.durationMinutes * 60);
  const [runtimeMap, setRuntimeMap] = useState<Record<string, QuestionRuntimeState>>({});
  const [anomalyList, setAnomalyList] = useState<QuestionAttemptLog[]>([]);
  const [debriefTags, setDebriefTags] = useState<Record<string, PostTestTag>>({});
  const [report, setReport] = useState<DiagnosticReport | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  // Active-time tracking refs
  const visitStartRef = useRef<number>(Date.now());
  const firstClickRef = useRef<number | null>(null);
  const pausedAtRef = useRef<number | null>(null);
  const pausedAccumRef = useRef<number>(0);
  const totalAppLeavesRef = useRef<number>(0);
  const currentQIdRef = useRef<string>(blueprint.questions[0]?.id || '');

  // Reset state whenever modal opens
  useEffect(() => {
    if (!visible) return;
    const initStudied: Record<string, boolean> = {};
    blueprint.subTopics.forEach((st) => {
      initStudied[st] = false;
    });
    const initRuntime: Record<string, QuestionRuntimeState> = {};
    blueprint.questions.forEach((q) => {
      initRuntime[q.id] = {
        selectedOption: null,
        confidence: null,
        markedForReview: false,
        answerHistory: [],
        visits: [],
        appLeaves: 0,
      };
    });
    setPhase('pretest');
    setStudiedTopics(initStudied);
    setCurrentIdx(0);
    setSecondsLeft(blueprint.durationMinutes * 60);
    setRuntimeMap(initRuntime);
    setAnomalyList([]);
    setDebriefTags({});
    setReport(null);
    setCopiedJson(false);
    totalAppLeavesRef.current = 0;
    currentQIdRef.current = blueprint.questions[0]?.id || '';
  }, [visible, blueprint]);

  // Countdown timer during quiz phase
  useEffect(() => {
    if (!visible || phase !== 'quiz') return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [visible, phase]);

  // Auto-submit if countdown hits 0
  useEffect(() => {
    if (visible && phase === 'quiz' && secondsLeft === 0) {
      handleFinishQuiz();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, phase, visible]);

  // Pause active timer & log app leaves when backgrounded (mobile + web)
  useEffect(() => {
    if (!visible || phase !== 'quiz') return;

    const handleLeave = () => {
      if (pausedAtRef.current === null) {
        pausedAtRef.current = Date.now();
        totalAppLeavesRef.current += 1;
        const qId = currentQIdRef.current;
        setRuntimeMap((prev) => {
          const cur = prev[qId];
          if (!cur) return prev;
          return {
            ...prev,
            [qId]: { ...cur, appLeaves: cur.appLeaves + 1 },
          };
        });
      }
    };

    const handleReturn = () => {
      if (pausedAtRef.current !== null) {
        pausedAccumRef.current += Date.now() - pausedAtRef.current;
        pausedAtRef.current = null;
      }
    };

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') handleLeave();
      else handleReturn();
    });

    let onVisChange: (() => void) | null = null;
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      onVisChange = () => {
        if (document.hidden) handleLeave();
        else handleReturn();
      };
      document.addEventListener('visibilitychange', onVisChange);
    }

    return () => {
      sub.remove();
      if (onVisChange && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisChange);
      }
    };
  }, [visible, phase]);

  const flushCurrentVisit = useCallback(
    (qId: string, mapSnapshot?: Record<string, QuestionRuntimeState>) => {
      const now = Date.now();
      let pausedMs = pausedAccumRef.current;
      if (pausedAtRef.current !== null) {
        pausedMs += now - pausedAtRef.current;
      }
      const rawDur = Math.max(0, now - visitStartRef.current);
      const activeDurationMs = Math.max(0, rawDur - pausedMs);
      const visit: QuestionVisit = {
        enteredMs: visitStartRef.current,
        firstClickMs: firstClickRef.current,
        leftMs: now,
        activeDurationMs,
      };

      const sourceMap = mapSnapshot || runtimeMap;
      const cur = sourceMap[qId];
      if (!cur) return sourceMap;
      const updatedMap = {
        ...sourceMap,
        [qId]: {
          ...cur,
          visits: [...cur.visits, visit],
        },
      };
      setRuntimeMap(updatedMap);
      return updatedMap;
    },
    [runtimeMap]
  );

  const startVisitFor = (qId: string) => {
    currentQIdRef.current = qId;
    visitStartRef.current = Date.now();
    firstClickRef.current = null;
    pausedAtRef.current = null;
    pausedAccumRef.current = 0;
  };

  const handleStartQuiz = () => {
    setPhase('quiz');
    setCurrentIdx(0);
    setSecondsLeft(blueprint.durationMinutes * 60);
    startVisitFor(blueprint.questions[0].id);
  };

  const goToQuestion = (nextIdx: number) => {
    if (nextIdx === currentIdx || nextIdx < 0 || nextIdx >= blueprint.questions.length) return;
    const prevQ = blueprint.questions[currentIdx];
    const nextQ = blueprint.questions[nextIdx];
    flushCurrentVisit(prevQ.id);
    setCurrentIdx(nextIdx);
    startVisitFor(nextQ.id);
  };

  const handleSelectOption = (opt: OptionKey) => {
    const q = blueprint.questions[currentIdx];
    const now = Date.now();
    if (firstClickRef.current === null) {
      firstClickRef.current = now;
    }
    setRuntimeMap((prev) => {
      const cur = prev[q.id];
      if (!cur) return prev;
      const lastOpt = cur.answerHistory[cur.answerHistory.length - 1]?.option;
      const nextHistory =
        lastOpt === opt
          ? cur.answerHistory
          : [...cur.answerHistory, { option: opt, timestampMs: now }];
      return {
        ...prev,
        [q.id]: {
          ...cur,
          selectedOption: opt,
          answerHistory: nextHistory,
        },
      };
    });
  };

  const handleSelectConfidence = (conf: ConfidenceLevel) => {
    const q = blueprint.questions[currentIdx];
    if (firstClickRef.current === null) {
      firstClickRef.current = Date.now();
    }
    setRuntimeMap((prev) => {
      const cur = prev[q.id];
      if (!cur) return prev;
      return {
        ...prev,
        [q.id]: { ...cur, confidence: conf },
      };
    });
  };

  const handleToggleReview = () => {
    const q = blueprint.questions[currentIdx];
    setRuntimeMap((prev) => {
      const cur = prev[q.id];
      if (!cur) return prev;
      return {
        ...prev,
        [q.id]: { ...cur, markedForReview: !cur.markedForReview },
      };
    });
  };

  const buildAttemptLogs = (
    finalRuntime: Record<string, QuestionRuntimeState>,
    tags: Record<string, PostTestTag>
  ): QuestionAttemptLog[] => {
    return blueprint.questions.map((q) => {
      const st = finalRuntime[q.id];
      const totalActiveMs = (st?.visits || []).reduce((s, v) => s + v.activeDurationMs, 0);
      const finalOption = st?.selectedOption || null;
      const isCorrect = finalOption === q.correctOption;
      const conf = st?.confidence || null;
      const misconceptionLabel =
        !isCorrect && finalOption ? q.distractorMap[finalOption] || null : null;
      return {
        questionId: q.id,
        number: q.number,
        subTopic: q.subTopic,
        difficulty: q.difficulty,
        role: q.role,
        expectedTimeSec: q.expectedTimeSec,
        studentMarkedStudied: !!studiedTopics[q.subTopic],
        visits: st?.visits || [],
        totalActiveMs,
        answerHistory: st?.answerHistory || [],
        finalOption,
        markedForReview: !!st?.markedForReview,
        confidence: conf,
        correctOption: q.correctOption,
        isCorrect,
        certaintyPoints: computeCertaintyPoints(isCorrect, conf),
        misconceptionLabel,
        postTestTag: tags[q.id] || null,
        appLeavesDuringQuestion: st?.appLeaves || 0,
      };
    });
  };

  const handleFinishQuiz = () => {
    const curQ = blueprint.questions[currentIdx];
    const finalizedMap = flushCurrentVisit(curQ.id);
    const logs = buildAttemptLogs(finalizedMap, {});
    const anomalies = selectAnomalyQuestions(logs, 5);
    setAnomalyList(anomalies);
    setPhase('debrief');
  };

  const confirmSubmitPrompt = () => {
    const answeredCount = blueprint.questions.filter(
      (q) => !!runtimeMap[q.id]?.selectedOption
    ).length;
    const unanswered = blueprint.questions.length - answeredCount;
    const msg =
      unanswered > 0
        ? `You answered ${answeredCount}/${blueprint.questions.length} questions (${unanswered} unanswered). Submit now for your diagnosis?`
        : `Submit all ${blueprint.questions.length} answers for your diagnosis?`;

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(msg)) {
        handleFinishQuiz();
      }
      return;
    }
    Alert.alert('Submit Diagnostic Test?', msg, [
      { text: 'Keep Working', style: 'cancel' },
      { text: 'Submit', onPress: handleFinishQuiz },
    ]);
  };

  const handleCompleteDebrief = () => {
    const logs = buildAttemptLogs(runtimeMap, debriefTags);
    const finalReport = buildDiagnosticReport(
      blueprint,
      logs,
      totalAppLeavesRef.current
    );
    setReport(finalReport);
    setPhase('report');
  };

  const handleCopyJson = async () => {
    if (!report) return;
    try {
      const payload = {
        student: { name: studentName || 'Pilot User', rollNo: studentRollNo || 'PILOT' },
        ...report,
      };
      await Clipboard.setStringAsync(JSON.stringify(payload, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2500);
    } catch {
      Alert.alert('Copy Failed', 'Could not copy JSON to clipboard.');
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const currentQ = blueprint.questions[currentIdx];
  const currentState = currentQ ? runtimeMap[currentQ.id] : undefined;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        {/* TOP HEADER */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={() => {
              if (phase === 'quiz') {
                if (Platform.OS === 'web') {
                  if (typeof window !== 'undefined' && window.confirm('Exit this diagnostic test? Progress will be lost.')) {
                    onClose();
                  }
                } else {
                  Alert.alert('Exit Test?', 'Your current diagnostic progress will be lost.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Exit', style: 'destructive', onPress: onClose },
                  ]);
                }
              } else {
                onClose();
              }
            }}
          >
            <Ionicons name="close" size={20} color="#0F172A" />
          </TouchableOpacity>

          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {blueprint.chapter}
            </Text>
            <Text style={styles.headerSub}>
              Class {blueprint.classLevel} {blueprint.subject} • Diagnostic Pilot
            </Text>
          </View>

          {phase === 'quiz' && (
            <View style={[styles.timerPill, secondsLeft < 180 && styles.timerPillDanger]}>
              <Ionicons
                name="time-outline"
                size={14}
                color={secondsLeft < 180 ? '#DC2626' : '#1D4ED8'}
              />
              <Text
                style={[styles.timerText, secondsLeft < 180 && { color: '#DC2626' }]}
              >
                {formatTimer(secondsLeft)}
              </Text>
            </View>
          )}
        </View>

        {/* PHASE 1: 10-SECOND PRE-TEST CHECK */}
        {phase === 'pretest' && (
          <ScrollView contentContainerStyle={styles.bodyPad}>
            <View style={styles.infoBanner}>
              <Ionicons name="analytics-outline" size={20} color="#1D4ED8" />
              <Text style={styles.infoBannerText}>
                This 18-question diagnostic checks <Text style={styles.bold}>how</Text> you solve — pacing, confidence, traps &amp; misconceptions — not just your score.
              </Text>
            </View>

            <Text style={styles.sectionTitle}>1. 10-Second Pre-Test Check</Text>
            <Text style={styles.sectionSub}>
              Tap only the sub-topics you have actually studied before today:
            </Text>

            <View style={styles.topicList}>
              {blueprint.subTopics.map((topic) => {
                const checked = !!studiedTopics[topic];
                return (
                  <TouchableOpacity
                    key={topic}
                    style={[styles.topicItem, checked && styles.topicItemChecked]}
                    onPress={() =>
                      setStudiedTopics((prev) => ({ ...prev, [topic]: !prev[topic] }))
                    }
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name={checked ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={checked ? '#1D4ED8' : '#94A3B8'}
                    />
                    <Text style={[styles.topicLabel, checked && styles.topicLabelChecked]}>
                      {topic}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.scoringBox}>
              <Text style={styles.scoringTitle}>Certainty Scoring (Be Honest!)</Text>
              <Text style={styles.scoringLine}>• <Text style={styles.bold}>Sure</Text>: +3 if right, <Text style={{ color: '#DC2626', fontWeight: '700' }}>−2 if wrong</Text></Text>
              <Text style={styles.scoringLine}>• <Text style={styles.bold}>Unsure</Text>: +2 if right, 0 if wrong</Text>
              <Text style={styles.scoringLine}>• <Text style={styles.bold}>Guess</Text>: +1 if right, 0 if wrong</Text>
              <Text style={styles.scoringHint}>
                Tip: Use Skip / Mark for Review freely — you can jump back to any question anytime.
              </Text>
            </View>

            <TouchableOpacity style={styles.primaryBtn} onPress={handleStartQuiz} activeOpacity={0.85}>
              <Text style={styles.primaryBtnText}>Start {blueprint.durationMinutes}-Min Diagnostic</Text>
              <Ionicons name="arrow-forward" size={18} color="#fff" />
            </TouchableOpacity>
          </ScrollView>
        )}

        {/* PHASE 2: INSTRUMENTED QUIZ */}
        {phase === 'quiz' && currentQ && (
          <View style={{ flex: 1 }}>
            {/* Question Palette */}
            <View style={styles.paletteWrap}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.paletteScroll}>
                {blueprint.questions.map((q, idx) => {
                  const st = runtimeMap[q.id];
                  const isCurrent = idx === currentIdx;
                  const isAnswered = !!st?.selectedOption;
                  const isReview = !!st?.markedForReview;
                  return (
                    <TouchableOpacity
                      key={q.id}
                      style={[
                        styles.paletteChip,
                        isAnswered && styles.paletteChipAnswered,
                        isReview && styles.paletteChipReview,
                        isCurrent && styles.paletteChipCurrent,
                      ]}
                      onPress={() => goToQuestion(idx)}
                    >
                      <Text
                        style={[
                          styles.paletteChipText,
                          (isAnswered || isCurrent) && { color: '#fff' },
                          isReview && !isCurrent && { color: '#92400E' },
                        ]}
                      >
                        {q.number}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            <ScrollView contentContainerStyle={styles.bodyPad}>
              <View style={styles.qMetaRow}>
                <Text style={styles.qNumBadge}>Question {currentQ.number} of {blueprint.questions.length}</Text>
                <TouchableOpacity
                  style={[styles.reviewBtn, currentState?.markedForReview && styles.reviewBtnActive]}
                  onPress={handleToggleReview}
                >
                  <Ionicons
                    name={currentState?.markedForReview ? 'bookmark' : 'bookmark-outline'}
                    size={14}
                    color={currentState?.markedForReview ? '#B45309' : '#475569'}
                  />
                  <Text
                    style={[
                      styles.reviewBtnText,
                      currentState?.markedForReview && { color: '#B45309' },
                    ]}
                  >
                    {currentState?.markedForReview ? 'Marked' : 'Skip / Review'}
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.questionText}>{currentQ.question}</Text>

              {/* Options */}
              <View style={styles.optionsWrap}>
                {(['A', 'B', 'C', 'D'] as OptionKey[]).map((key) => {
                  const selected = currentState?.selectedOption === key;
                  return (
                    <TouchableOpacity
                      key={key}
                      style={[styles.optionCard, selected && styles.optionCardSelected]}
                      onPress={() => handleSelectOption(key)}
                      activeOpacity={0.8}
                    >
                      <View style={[styles.optionLetter, selected && styles.optionLetterSelected]}>
                        <Text style={[styles.optionLetterText, selected && { color: '#fff' }]}>
                          {key}
                        </Text>
                      </View>
                      <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
                        {currentQ.options[key]}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* 1-Tap Confidence Selector */}
              <View style={styles.confBox}>
                <Text style={styles.confLabel}>How sure are you?</Text>
                <View style={styles.confRow}>
                  {(
                    [
                      { id: 'guess', label: 'Guess', sub: '+1 / 0' },
                      { id: 'unsure', label: 'Unsure', sub: '+2 / 0' },
                      { id: 'sure', label: 'Sure', sub: '+3 / −2' },
                    ] as const
                  ).map((c) => {
                    const active = currentState?.confidence === c.id;
                    return (
                      <TouchableOpacity
                        key={c.id}
                        style={[styles.confBtn, active && styles.confBtnActive]}
                        onPress={() => handleSelectConfidence(c.id)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.confBtnTitle, active && { color: '#fff' }]}>
                          {c.label}
                        </Text>
                        <Text style={[styles.confBtnSub, active && { color: '#DBEAFE' }]}>
                          {c.sub}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            {/* Bottom Nav */}
            <View style={styles.bottomBar}>
              <TouchableOpacity
                style={[styles.navBtn, currentIdx === 0 && { opacity: 0.4 }]}
                disabled={currentIdx === 0}
                onPress={() => goToQuestion(currentIdx - 1)}
              >
                <Ionicons name="chevron-back" size={16} color="#334155" />
                <Text style={styles.navBtnText}>Prev</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.submitMiniBtn} onPress={confirmSubmitPrompt}>
                <Text style={styles.submitMiniBtnText}>Submit Test</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.navBtn,
                  currentIdx === blueprint.questions.length - 1 && { opacity: 0.4 },
                ]}
                disabled={currentIdx === blueprint.questions.length - 1}
                onPress={() => goToQuestion(currentIdx + 1)}
              >
                <Text style={styles.navBtnText}>Next</Text>
                <Ionicons name="chevron-forward" size={16} color="#334155" />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* PHASE 3: 60-SECOND ANOMALY DEBRIEF */}
        {phase === 'debrief' && (
          <ScrollView contentContainerStyle={styles.bodyPad}>
            <View style={styles.infoBanner}>
              <Ionicons name="sparkles-outline" size={20} color="#1D4ED8" />
              <Text style={styles.infoBannerText}>
                Quick 60-second check! Tap what really happened on these{' '}
                <Text style={styles.bold}>{anomalyList.length} key questions</Text> so your diagnosis is spot-on.
              </Text>
            </View>

            {anomalyList.map((item) => {
              const qObj = blueprint.questions.find((q) => q.id === item.questionId);
              const selectedTag = debriefTags[item.questionId];
              return (
                <View key={item.questionId} style={styles.debriefCard}>
                  <View style={styles.debriefTop}>
                    <Text style={styles.debriefQNum}>Q{item.number} • {item.subTopic}</Text>
                    <Text style={styles.debriefTime}>
                      {Math.round(item.totalActiveMs / 1000)}s spent
                    </Text>
                  </View>
                  <Text style={styles.debriefQText} numberOfLines={2}>
                    {qObj?.question}
                  </Text>
                  <View style={styles.tagGrid}>
                    {POST_TEST_TAGS.map((t) => {
                      const active = selectedTag === t.id;
                      return (
                        <TouchableOpacity
                          key={t.id}
                          style={[styles.tagChip, active && styles.tagChipActive]}
                          onPress={() =>
                            setDebriefTags((prev) => ({ ...prev, [item.questionId]: t.id }))
                          }
                        >
                          <Ionicons
                            name={t.icon}
                            size={13}
                            color={active ? '#fff' : '#475569'}
                          />
                          <Text style={[styles.tagChipText, active && { color: '#fff' }]}>
                            {t.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              );
            })}

            <TouchableOpacity style={styles.primaryBtn} onPress={handleCompleteDebrief}>
              <Text style={styles.primaryBtnText}>Generate My Diagnosis</Text>
              <Ionicons name="analytics" size={18} color="#fff" />
            </TouchableOpacity>
          </ScrollView>
        )}

        {/* PHASE 4: FULL DIAGNOSTIC REPORT */}
        {phase === 'report' && report && (
          <ScrollView contentContainerStyle={styles.bodyPad}>
            {/* Top Score Summary */}
            <View style={styles.scoreGrid}>
              <View style={styles.scoreBox}>
                <Text style={styles.scoreVal}>
                  {report.rawScore}/{report.totalQuestions}
                </Text>
                <Text style={styles.scoreLbl}>Raw Score</Text>
              </View>
              <View style={styles.scoreBox}>
                <Text style={[styles.scoreVal, { color: '#1D4ED8' }]}>
                  {report.certaintyScore}/{report.maxCertaintyScore}
                </Text>
                <Text style={styles.scoreLbl}>Certainty Score</Text>
              </View>
              <View style={[styles.scoreBox, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
                <Text style={[styles.scoreVal, { color: '#059669' }]}>
                  +{report.recoverableMarks}
                </Text>
                <Text style={styles.scoreLbl}>Recoverable</Text>
              </View>
            </View>

            <Text style={styles.metaLine}>
              Active Time: {Math.floor(report.totalActiveSec / 60)}m {report.totalActiveSec % 60}s • App Leaves: {report.totalAppLeaves}
            </Text>

            {/* Behavioral Factors */}
            <Text style={styles.sectionTitle}>Behavioral Diagnosis</Text>
            {report.factors.length === 0 ? (
              <View style={styles.cleanCard}>
                <Ionicons name="checkmark-circle" size={20} color="#059669" />
                <Text style={styles.cleanCardText}>
                  Clean exam habits! No major time-trap panic, tilt, or second-guessing patterns detected.
                </Text>
              </View>
            ) : (
              report.factors.map((f) => (
                <View key={f.id} style={styles.factorCard}>
                  <View style={styles.factorTop}>
                    <Text style={styles.factorTitle}>{f.title}</Text>
                    <View
                      style={[
                        styles.sevPill,
                        f.severity === 'high' ? styles.sevHigh : styles.sevMed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.sevText,
                          f.severity === 'high' ? { color: '#B91C1C' } : { color: '#B45309' },
                        ]}
                      >
                        {f.severity.toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.factorSummary}>{f.summary}</Text>
                </View>
              ))
            )}

            {/* Specific Misconceptions */}
            {report.misconceptions.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Exact Mistakes &amp; Misconceptions</Text>
                {report.misconceptions.map((m) => (
                  <View key={m.questionNumber} style={styles.miscCard}>
                    <Text style={styles.miscHead}>
                      Q{m.questionNumber} • Picked {m.chosenOption} (Right: {m.correctOption})
                      {m.confidence ? ` • ${m.confidence.toUpperCase()}` : ''}
                    </Text>
                    <Text style={styles.miscBody}>{m.label}</Text>
                  </View>
                ))}
              </>
            )}

            {/* Sub-Topic Breakdown */}
            <Text style={styles.sectionTitle}>Sub-Topic Breakdown</Text>
            {report.subTopicStats.map((st) => (
              <View key={st.subTopic} style={styles.subRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.subName}>{st.subTopic}</Text>
                  <Text style={styles.subMeta}>
                    {st.studied ? 'Marked Studied' : 'Not Studied'} • Avg {st.avgSec}s/Q
                  </Text>
                </View>
                <Text style={styles.subScore}>
                  {st.correct}/{st.total}
                </Text>
              </View>
            ))}

            {/* Copy Full JSON */}
            <TouchableOpacity style={styles.copyBtn} onPress={handleCopyJson} activeOpacity={0.85}>
              <Ionicons
                name={copiedJson ? 'checkmark-circle' : 'copy-outline'}
                size={16}
                color="#1D4ED8"
              />
              <Text style={styles.copyBtnText}>
                {copiedJson ? 'Copied Diagnostic JSON!' : 'Copy Full Diagnostic JSON'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.primaryBtn} onPress={onClose}>
              <Text style={styles.primaryBtnText}>Done</Text>
            </TouchableOpacity>
          </ScrollView>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 15, fontFamily: 'Inter_700Bold', color: '#0F172A' },
  headerSub: { fontSize: 11, fontFamily: 'Inter_400Regular', color: '#64748B' },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  timerPillDanger: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  timerText: { fontSize: 13, fontFamily: 'Inter_700Bold', color: '#1D4ED8' },
  bodyPad: { padding: 16, paddingBottom: 32 },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  infoBannerText: { flex: 1, fontSize: 12.5, fontFamily: 'Inter_400Regular', color: '#1E3A8A', lineHeight: 18 },
  bold: { fontFamily: 'Inter_700Bold' },
  sectionTitle: { fontSize: 15, fontFamily: 'Inter_700Bold', color: '#0F172A', marginTop: 10, marginBottom: 6 },
  sectionSub: { fontSize: 12.5, fontFamily: 'Inter_400Regular', color: '#64748B', marginBottom: 10 },
  topicList: { gap: 8, marginBottom: 16 },
  topicItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
  },
  topicItemChecked: { borderColor: '#3B82F6', backgroundColor: '#EFF6FF' },
  topicLabel: { flex: 1, fontSize: 13, fontFamily: 'Inter_500Medium', color: '#334155' },
  topicLabelChecked: { color: '#1E3A8A', fontFamily: 'Inter_600SemiBold' },
  scoringBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    marginBottom: 18,
    gap: 4,
  },
  scoringTitle: { fontSize: 13, fontFamily: 'Inter_700Bold', color: '#0F172A', marginBottom: 4 },
  scoringLine: { fontSize: 12.5, fontFamily: 'Inter_400Regular', color: '#334155' },
  scoringHint: { fontSize: 11.5, fontFamily: 'Inter_400Regular', color: '#64748B', marginTop: 6 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#1D4ED8',
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 10,
  },
  primaryBtnText: { fontSize: 14, fontFamily: 'Inter_700Bold', color: '#FFFFFF' },
  paletteWrap: { backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0', paddingVertical: 8 },
  paletteScroll: { paddingHorizontal: 14, gap: 6 },
  paletteChip: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paletteChipAnswered: { backgroundColor: '#2563EB' },
  paletteChipReview: { backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#F59E0B' },
  paletteChipCurrent: { backgroundColor: '#0F172A' },
  paletteChipText: { fontSize: 12, fontFamily: 'Inter_700Bold', color: '#334155' },
  qMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  qNumBadge: { fontSize: 12, fontFamily: 'Inter_700Bold', color: '#1D4ED8' },
  reviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  reviewBtnActive: { backgroundColor: '#FEF3C7' },
  reviewBtnText: { fontSize: 11.5, fontFamily: 'Inter_600SemiBold', color: '#475569' },
  questionText: { fontSize: 15, fontFamily: 'Inter_600SemiBold', color: '#0F172A', lineHeight: 22, marginBottom: 16 },
  optionsWrap: { gap: 10, marginBottom: 18 },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
  },
  optionCardSelected: { borderColor: '#1D4ED8', backgroundColor: '#EFF6FF' },
  optionLetter: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLetterSelected: { backgroundColor: '#1D4ED8' },
  optionLetterText: { fontSize: 12, fontFamily: 'Inter_700Bold', color: '#334155' },
  optionText: { flex: 1, fontSize: 13.5, fontFamily: 'Inter_500Medium', color: '#1E293B', lineHeight: 19 },
  optionTextSelected: { color: '#1E3A8A', fontFamily: 'Inter_600SemiBold' },
  confBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
  },
  confLabel: { fontSize: 12, fontFamily: 'Inter_700Bold', color: '#334155', marginBottom: 8 },
  confRow: { flexDirection: 'row', gap: 8 },
  confBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  confBtnActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  confBtnTitle: { fontSize: 12.5, fontFamily: 'Inter_700Bold', color: '#0F172A' },
  confBtnSub: { fontSize: 10, fontFamily: 'Inter_500Medium', color: '#64748B', marginTop: 1 },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  navBtnText: { fontSize: 12.5, fontFamily: 'Inter_600SemiBold', color: '#334155' },
  submitMiniBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
  },
  submitMiniBtnText: { fontSize: 12.5, fontFamily: 'Inter_700Bold', color: '#FFFFFF' },
  debriefCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 12,
  },
  debriefTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  debriefQNum: { fontSize: 12, fontFamily: 'Inter_700Bold', color: '#1D4ED8', flex: 1 },
  debriefTime: { fontSize: 11.5, fontFamily: 'Inter_600SemiBold', color: '#64748B' },
  debriefQText: { fontSize: 12.5, fontFamily: 'Inter_400Regular', color: '#334155', marginBottom: 10 },
  tagGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tagChipActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  tagChipText: { fontSize: 11.5, fontFamily: 'Inter_600SemiBold', color: '#334155' },
  scoreGrid: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  scoreBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    alignItems: 'center',
  },
  scoreVal: { fontSize: 20, fontFamily: 'Inter_700Bold', color: '#0F172A' },
  scoreLbl: { fontSize: 11, fontFamily: 'Inter_500Medium', color: '#64748B', marginTop: 2 },
  metaLine: { fontSize: 12, fontFamily: 'Inter_500Medium', color: '#64748B', textAlign: 'center', marginBottom: 12 },
  cleanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  cleanCardText: { flex: 1, fontSize: 12.5, fontFamily: 'Inter_500Medium', color: '#065F46' },
  factorCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 8,
  },
  factorTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  factorTitle: { fontSize: 13.5, fontFamily: 'Inter_700Bold', color: '#0F172A', flex: 1 },
  sevPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  sevHigh: { backgroundColor: '#FEE2E2' },
  sevMed: { backgroundColor: '#FEF3C7' },
  sevText: { fontSize: 10, fontFamily: 'Inter_700Bold' },
  factorSummary: { fontSize: 12.5, fontFamily: 'Inter_400Regular', color: '#475569', lineHeight: 18 },
  miscCard: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  miscHead: { fontSize: 12, fontFamily: 'Inter_700Bold', color: '#92400E', marginBottom: 2 },
  miscBody: { fontSize: 12, fontFamily: 'Inter_400Regular', color: '#78350F', lineHeight: 17 },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    marginBottom: 6,
  },
  subName: { fontSize: 12.5, fontFamily: 'Inter_600SemiBold', color: '#0F172A' },
  subMeta: { fontSize: 11, fontFamily: 'Inter_400Regular', color: '#64748B', marginTop: 1 },
  subScore: { fontSize: 14, fontFamily: 'Inter_700Bold', color: '#1D4ED8' },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 12,
  },
  copyBtnText: { fontSize: 13, fontFamily: 'Inter_700Bold', color: '#1D4ED8' },
});

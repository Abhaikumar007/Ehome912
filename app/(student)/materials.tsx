import React, { useState, useMemo, useEffect, useCallback, useDeferredValue } from 'react';
import {
  View,
  Text,
  ScrollView,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Image,
  TextInput,
  Linking,
  Alert,
  Platform,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Colors } from '../../constants/colors';
import { useAuth } from '../../lib/authContext';
import { DataService } from '../../lib/dataService';
import { supabase } from '../../lib/supabase';
import {
  CLASS_12_PYQ_DATA,
  CLASS_12_SUBJECTS_LIST,
  PyqSubject,
  PyqCard,
  PyqLink,
} from '../../constants/class12PyqData';
import {
  CLASS_10_PYQ_DATA,
  CLASS_10_SUBJECTS_LIST,
} from '../../constants/class10PyqData';
import {
  CLASS_10_CBSE_PYQ_DATA,
  CLASS_10_CBSE_SUBJECTS_LIST,
} from '../../constants/class10CbsePyqData';
import {
  CLASS_12_CBSE_PYQ_DATA,
  CLASS_12_CBSE_SUBJECTS_LIST,
} from '../../constants/class12CbsePyqData';
import {
  CLASS_11_PYQ_DATA,
  CLASS_11_SUBJECTS_LIST,
} from '../../constants/class11PyqData';
import {
  CLASS_6_PYQ_DATA,
  CLASS_6_SUBJECTS_LIST,
} from '../../constants/class6PyqData';
import {
  CLASS_7_PYQ_DATA,
  CLASS_7_SUBJECTS_LIST,
} from '../../constants/class7PyqData';
import {
  CLASS_8_PYQ_DATA,
  CLASS_8_SUBJECTS_LIST,
} from '../../constants/class8PyqData';
import {
  CLASS_9_PYQ_DATA,
  CLASS_9_SUBJECTS_LIST,
} from '../../constants/class9PyqData';
import { getAppLogoSource } from '../../constants/seasonalTheme';
import { VirtualLabSection } from '../../components/VirtualLabSection';

// Map icon names to valid Ionicons
const getSubjectIonIcon = (iconName: string): any => {
  switch (iconName) {
    case 'calculator':
      return 'calculator-outline';
    case 'magnet':
      return 'magnet-outline';
    case 'flask':
      return 'flask-outline';
    case 'fitness':
      return 'leaf-outline';
    case 'laptop':
      return 'laptop-outline';
    case 'bar-chart':
      return 'bar-chart-outline';
    case 'business':
      return 'business-outline';
    case 'globe':
      return 'globe-outline';
    case 'book':
      return 'book-outline';
    case 'feather':
      return 'create-outline';
    case 'language':
      return 'language-outline';
    case 'moon':
      return 'moon-outline';
    case 'folder':
    default:
      return 'folder-outline';
  }
};

const CATEGORIES = [
  { id: 'all', label: 'All Exams' },
  { id: 'board-exams', label: 'Board Exams' },
  { id: 'model-exams', label: 'Model Exams' },
  { id: 'terminal-exams', label: 'Terminal Exams' },
  { id: 'practice-sets', label: 'Practice Sets' },
];

type MaterialListItem =
  | { type: 'section'; id: string; title: string; count: number }
  | { type: 'card'; id: string; card: PyqCard }
  | { type: 'practice'; id: string; practiceSets: { url: string; label: string }[] };

const SectionHeaderRow = React.memo(function SectionHeaderRow({
  title,
  count,
}: {
  title: string;
  count: number;
}) {
  return (
    <View style={styles.sectionBar}>
      <Text style={styles.sectionBarTitle}>{title}</Text>
      <View style={styles.sectionBarBadge}>
        <Text style={styles.sectionBarBadgeText}>{count}</Text>
      </View>
    </View>
  );
});

const PaperCardRow = React.memo(function PaperCardRow({
  card,
  onOpenLink,
}: {
  card: PyqCard;
  onOpenLink: (link: PyqLink) => void;
}) {
  return (
    <View style={styles.paperCard}>
      <View style={styles.cardTop}>
        <View style={styles.yearPill}>
          <Text style={styles.yearPillText}>{card.year || 'Exam'}</Text>
        </View>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {card.title}
        </Text>
      </View>

      <View style={styles.cardActions}>
        {card.links.map((link, idx) => {
          const isQp = link.type === 'qp';
          return (
            <TouchableOpacity
              key={idx}
              style={[styles.linkBtn, isQp ? styles.linkBtnQp : styles.linkBtnKey]}
              onPress={() => onOpenLink(link)}
              activeOpacity={0.7}
            >
              <Ionicons
                name={isQp ? 'document-text' : 'checkmark-circle'}
                size={15}
                color="#fff"
              />
              <Text style={styles.linkBtnText} numberOfLines={1}>
                {link.label}
              </Text>
              <Ionicons name="open-outline" size={13} color="rgba(255,255,255,0.7)" />
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
});

const PracticeGridRow = React.memo(function PracticeGridRow({
  practiceSets,
  onOpenLink,
}: {
  practiceSets: { url: string; label: string }[];
  onOpenLink: (link: { url: string; label: string }) => void;
}) {
  return (
    <View style={styles.practiceGrid}>
      {practiceSets.map((pset, idx) => (
        <TouchableOpacity
          key={idx}
          style={styles.practiceSetCard}
          onPress={() => onOpenLink(pset)}
          activeOpacity={0.7}
        >
          <Ionicons name="document-attach" size={20} color="#DC2626" />
          <Text style={styles.practiceSetText} numberOfLines={2}>
            {pset.label}
          </Text>
          <View style={styles.openPill}>
            <Text style={styles.openPillText}>PDF</Text>
            <Ionicons name="open-outline" size={11} color={Colors.primary} />
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
});

export default function MaterialsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { student } = useAuth();

  const rollNo = student?.rollNo || '';

  // Determine if the student is strictly in Class 12, Class 11, or Class 10
  const isClass12Student = useMemo(() => {
    if (!student?.class) return false;
    const cls = String(student.class).toLowerCase();
    return /\b12\b/.test(cls) || cls.includes('plus two');
  }, [student?.class]);

  const isClass11Student = useMemo(() => {
    if (!student?.class) return false;
    const cls = String(student.class).toLowerCase();
    return /\b11\b/.test(cls) || cls.includes('plus one');
  }, [student?.class]);

  const isClass10Student = useMemo(() => {
    if (!student?.class) return false;
    const cls = String(student.class).toLowerCase();
    return /\b10\b/.test(cls) || cls.includes('sslc') || cls.includes('tenth');
  }, [student?.class]);

  const isClass9Student = useMemo(() => {
    if (!student?.class) return false;
    const cls = String(student.class).toLowerCase();
    return /\b9\b/.test(cls) || cls.includes('9th') || cls.includes('ninth');
  }, [student?.class]);

  const isClass8Student = useMemo(() => {
    if (!student?.class) return false;
    const cls = String(student.class).toLowerCase();
    return /\b8\b/.test(cls) || cls.includes('8th') || cls.includes('eighth');
  }, [student?.class]);

  const isClass7Student = useMemo(() => {
    if (!student?.class) return false;
    const cls = String(student.class).toLowerCase();
    return /\b7\b/.test(cls) || cls.includes('7th') || cls.includes('seventh');
  }, [student?.class]);

  const isClass6Student = useMemo(() => {
    if (!student?.class) return false;
    const cls = String(student.class).toLowerCase();
    return /\b6\b/.test(cls) || cls.includes('6th') || cls.includes('sixth');
  }, [student?.class]);

  const isClass6To9Student =
    isClass6Student || isClass7Student || isClass8Student || isClass9Student;

  const hasPyqAccess =
    isClass12Student || isClass11Student || isClass10Student || isClass6To9Student;

  // Board selector (Kerala State Board vs CBSE) for Class 10 & Class 12
  const defaultBoard = useMemo<'state' | 'cbse'>(() => {
    const syl = String(student?.syllabus || student?.batch || '').toLowerCase();
    return syl.includes('cbse') ? 'cbse' : 'state';
  }, [student?.syllabus, student?.batch]);

  const [selectedBoard, setSelectedBoard] = useState<'state' | 'cbse'>(defaultBoard);

  useEffect(() => {
    setSelectedBoard(defaultBoard);
  }, [defaultBoard]);

  const isCbseSelected = (isClass10Student || isClass12Student) && selectedBoard === 'cbse';
  const isClass10Cbse = isClass10Student && selectedBoard === 'cbse';
  const isClass12Cbse = isClass12Student && selectedBoard === 'cbse';

  // Active dataset strictly scoped to student's own class & selected board
  const pyqData: Record<string, PyqSubject> = isClass6Student
    ? CLASS_6_PYQ_DATA
    : isClass7Student
    ? CLASS_7_PYQ_DATA
    : isClass8Student
    ? CLASS_8_PYQ_DATA
    : isClass9Student
    ? CLASS_9_PYQ_DATA
    : isClass10Student
    ? (isClass10Cbse ? CLASS_10_CBSE_PYQ_DATA : CLASS_10_PYQ_DATA)
    : isClass11Student
    ? CLASS_11_PYQ_DATA
    : (isClass12Cbse ? CLASS_12_CBSE_PYQ_DATA : CLASS_12_PYQ_DATA);

  const subjectsList = isClass6Student
    ? CLASS_6_SUBJECTS_LIST
    : isClass7Student
    ? CLASS_7_SUBJECTS_LIST
    : isClass8Student
    ? CLASS_8_SUBJECTS_LIST
    : isClass9Student
    ? CLASS_9_SUBJECTS_LIST
    : isClass10Student
    ? (isClass10Cbse ? CLASS_10_CBSE_SUBJECTS_LIST : CLASS_10_SUBJECTS_LIST)
    : isClass11Student
    ? CLASS_11_SUBJECTS_LIST
    : (isClass12Cbse ? CLASS_12_CBSE_SUBJECTS_LIST : CLASS_12_SUBJECTS_LIST);

  // Fee state for locking
  const [fees, setFees] = useState<any>(null);
  const [feesLoading, setFeesLoading] = useState<boolean>(hasPyqAccess);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const loadFeeStatus = useCallback(async (forceFresh = false) => {
    if (!rollNo || !hasPyqAccess) {
      setFeesLoading(false);
      return;
    }
    try {
      const f = await DataService.getFees(rollNo, forceFresh);
      if (f) setFees(f);
    } catch {
      // ignore
    } finally {
      setFeesLoading(false);
    }
  }, [rollNo, hasPyqAccess]);

  useEffect(() => {
    loadFeeStatus();

    if (!rollNo || !hasPyqAccess) return;

    // Realtime listener so materials auto-unlocks as soon as Admin approves fee
    const channel = supabase
      .channel(`materials_fee_sync_${rollNo}`)
      .on('broadcast', { event: 'fee_updated' }, (event) => {
        if (!event?.payload || event.payload.rollNo === rollNo) loadFeeStatus(true);
      })
      .on('broadcast', { event: 'fee_approved' }, (event) => {
        if (!event?.payload || event.payload.rollNo === rollNo) loadFeeStatus(true);
      })
      .on('broadcast', { event: 'fee_rejected' }, (event) => {
        if (!event?.payload || event.payload.rollNo === rollNo) loadFeeStatus(true);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [rollNo, hasPyqAccess, loadFeeStatus]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadFeeStatus(true);
    setRefreshing(false);
  };

  // Fee Paid & Pending Verification checks
  const isFeePaid = useMemo(() => {
    if (!fees) return false;
    return fees.isPaid === true || Number(fees.currentDue) === 0 || fees.status === 'paid';
  }, [fees]);

  const isFeePending = useMemo(() => {
    return fees?.status === 'pending_verification';
  }, [fees]);

  // Default subject for student
  const defaultSubjectKey = useMemo(() => {
    const rawSubs = student?.subjects;
    const studentSubs = (Array.isArray(rawSubs) ? rawSubs.join(' ') : String(rawSubs || '')).toLowerCase();
    if (isClass10Student) {
      if (selectedBoard === 'cbse') {
        if (studentSubs.includes('math')) return 'maths_standard';
        if (studentSubs.includes('sci') || studentSubs.includes('phys') || studentSubs.includes('chem') || studentSubs.includes('bio')) return 'science';
        if (studentSubs.includes('soc')) return 'social_science';
        if (studentSubs.includes('eng')) return 'english_language_literature';
        if (studentSubs.includes('hin')) return 'hindi_a';
        if (studentSubs.includes('sans')) return 'sanskrit';
        if (studentSubs.includes('comp')) return 'computer_applications';
        if (studentSubs.includes('it') || studentSubs.includes('info')) return 'information_technology';
        return 'maths_standard';
      }
      if (studentSubs.includes('math')) return 'maths';
      if (studentSubs.includes('phys')) return 'physics';
      if (studentSubs.includes('chem')) return 'chemistry';
      if (studentSubs.includes('bio')) return 'biology';
      if (studentSubs.includes('soc')) return 'social';
      if (studentSubs.includes('eng')) return 'english';
      if (studentSubs.includes('mal')) return 'malayalam1';
      if (studentSubs.includes('hin')) return 'hindi';
      if (studentSubs.includes('arab')) return 'arabic';
      return 'maths';
    }
    if (isClass11Student) {
      if (studentSubs.includes('math')) return 'maths';
      if (studentSubs.includes('phys')) return 'physics';
      if (studentSubs.includes('chem')) return 'chemistry';
      if (studentSubs.includes('bio')) return 'biology';
      if (studentSubs.includes('comp')) return 'computer';
      if (studentSubs.includes('comm') || studentSubs.includes('acc') || studentSubs.includes('bus') || studentSubs.includes('econ')) return 'commerce';
      if (studentSubs.includes('hum') || studentSubs.includes('hist') || studentSubs.includes('pol')) return 'humanities';
      if (studentSubs.includes('eng')) return 'english';
      if (studentSubs.includes('mal')) return 'malayalam1';
      if (studentSubs.includes('hin')) return 'hindi';
      if (studentSubs.includes('arab')) return 'arabic';
      return 'maths';
    }
    if (isClass12Student) {
      if (selectedBoard === 'cbse') {
        if (studentSubs.includes('applied')) return 'applied_maths';
        if (studentSubs.includes('math')) return 'mathematics';
        if (studentSubs.includes('phys')) return 'physics';
        if (studentSubs.includes('chem')) return 'chemistry';
        if (studentSubs.includes('bio')) return 'biology';
        if (studentSubs.includes('eng')) return 'english_core';
        if (studentSubs.includes('acc')) return 'accountancy';
        if (studentSubs.includes('bus')) return 'business_studies';
        if (studentSubs.includes('econ')) return 'economics';
        if (studentSubs.includes('hin')) return 'hindi_core';
        if (studentSubs.includes('psych')) return 'psychology';
        if (studentSubs.includes('hist')) return 'history';
        if (studentSubs.includes('geo')) return 'geography';
        if (studentSubs.includes('pol')) return 'political_science';
        return 'mathematics';
      }
      if (studentSubs.includes('phys')) return 'physics';
      if (studentSubs.includes('math')) return 'maths';
      if (studentSubs.includes('chem')) return 'chemistry';
      if (studentSubs.includes('bio')) return 'biology';
      if (studentSubs.includes('comp')) return 'computer';
      return 'physics';
    }
    return 'maths';
  }, [student?.subjects, isClass10Student, isClass11Student, isClass12Student, selectedBoard]);

  const [selectedSubjectKey, setSelectedSubjectKey] = useState<string>(defaultSubjectKey);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const deferredSearchQuery = useDeferredValue(searchQuery);

  useEffect(() => {
    setSelectedSubjectKey(defaultSubjectKey);
    setSelectedCategory('all');
    setSearchQuery('');
  }, [defaultSubjectKey, selectedBoard]);

  const currentSubject: PyqSubject =
    pyqData[selectedSubjectKey] || Object.values(pyqData)[0] || {
      subjectKey: 'maths',
      subjectName: 'Mathematics',
      icon: 'calculator',
      color: '#2563EB',
      bg: '#EFF6FF',
      sections: [],
    };

  const activeCategories = useMemo(() => {
    if (isCbseSelected) {
      return [
        { id: 'all', label: 'All Years' },
        ...currentSubject.sections.map((sec) => ({
          id: sec.id,
          label: sec.id.replace('year-', ''),
        })),
      ];
    }
    if (isClass6To9Student) {
      return [
        { id: 'all', label: 'All Exams' },
        ...currentSubject.sections.map((sec) => ({
          id: sec.id,
          label: sec.title.replace(/\s*\([^)]*\)/g, '').trim() || sec.title,
        })),
      ];
    }
    return CATEGORIES;
  }, [isCbseSelected, isClass6To9Student, currentSubject]);

  // Filter cards by category and search query
  const filteredSections = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();

    return currentSubject.sections
      .filter((sec) => {
        if (selectedCategory === 'all') return true;
        return sec.id === selectedCategory;
      })
      .map((sec) => {
        const matchingCards = sec.cards.filter((card) => {
          if (!q) return true;
          return (
            card.year.toLowerCase().includes(q) ||
            card.title.toLowerCase().includes(q) ||
            card.links.some((l) => l.label.toLowerCase().includes(q))
          );
        });

        const matchingPracticeSets = sec.practiceSets.filter((pset) => {
          if (!q) return true;
          return pset.label.toLowerCase().includes(q);
        });

        return {
          ...sec,
          cards: matchingCards,
          practiceSets: matchingPracticeSets,
        };
      })
      .filter((sec) => sec.cards.length > 0 || sec.practiceSets.length > 0);
  }, [currentSubject, selectedCategory, deferredSearchQuery]);

  const totalMatchingPapers = useMemo(() => {
    return filteredSections.reduce(
      (acc, sec) => acc + sec.cards.length + sec.practiceSets.length,
      0
    );
  }, [filteredSections]);

  const flatListData = useMemo<MaterialListItem[]>(() => {
    const items: MaterialListItem[] = [];
    for (const sec of filteredSections) {
      items.push({
        type: 'section',
        id: `sec-${sec.id}`,
        title: sec.title,
        count: sec.cards.length + sec.practiceSets.length,
      });
      for (const card of sec.cards) {
        items.push({
          type: 'card',
          id: `card-${sec.id}-${card.id}`,
          card,
        });
      }
      if (sec.practiceSets.length > 0) {
        items.push({
          type: 'practice',
          id: `prac-${sec.id}`,
          practiceSets: sec.practiceSets,
        });
      }
    }
    return items;
  }, [filteredSections]);

  const handleOpenLink = useCallback(async (link: PyqLink | { url: string; label: string }) => {
    try {
      const supported = await Linking.canOpenURL(link.url);
      if (supported) {
        await Linking.openURL(link.url);
      } else {
        await Linking.openURL(link.url);
      }
    } catch {
      Alert.alert(
        'Could Not Open Document',
        'Unable to open this Google Drive link. Please make sure you have internet access or Google Drive installed.'
      );
    }
  }, []);

  const renderMaterialItem = useCallback(
    ({ item }: { item: MaterialListItem }) => {
      if (item.type === 'section') {
        return <SectionHeaderRow title={item.title} count={item.count} />;
      }
      if (item.type === 'practice') {
        return <PracticeGridRow practiceSets={item.practiceSets} onOpenLink={handleOpenLink} />;
      }
      return <PaperCardRow card={item.card} onOpenLink={handleOpenLink} />;
    },
    [handleOpenLink]
  );

  const keyExtractor = useCallback((item: MaterialListItem) => item.id, []);

  const studentDisplayClass = student?.class || 'Class 12';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* Header with dynamic student class pill */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Image
            source={getAppLogoSource()}
            style={{ width: 34, height: 34, borderRadius: 8 }}
            resizeMode="contain"
          />
          <View>
            <Text style={styles.headerTitle}>EDU HOME</Text>
            <Text style={styles.headerSub}>YOUR SECOND HOME</Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <View style={styles.classPill}>
            <Text style={styles.classPillText}>{studentDisplayClass}</Text>
          </View>
          <TouchableOpacity onPress={() => router.push('/(student)/profile')}>
            {student?.photoUrl ? (
              <Image source={{ uri: student.photoUrl }} style={{ width: 34, height: 34, borderRadius: 17 }} />
            ) : (
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{student?.avatar || 'ST'}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {hasPyqAccess && !feesLoading && isFeePaid ? (
        <FlatList
          data={flatListData}
          renderItem={renderMaterialItem}
          keyExtractor={keyExtractor}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scroll, { paddingBottom: 32 + insets.bottom }]}
          initialNumToRender={8}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[Colors.primary]}
              tintColor={Colors.primary}
            />
          }
          ListHeaderComponent={
            <View>
              {/* Hero Banner */}
              <View style={styles.heroBanner}>
                <View style={styles.heroBadgeRow}>
                  <View style={styles.betaBadge}>
                    <Ionicons name="library" size={12} color="#fff" />
                    <Text style={styles.betaBadgeText}>OFFICIAL ARCHIVE</Text>
                  </View>
                  <View style={styles.feeClearedPill}>
                    <Ionicons name="checkmark-circle" size={12} color="#10B981" />
                    <Text style={styles.feeClearedPillText}>Tuition Cleared</Text>
                  </View>
                </View>

                <Text style={styles.heroTitle}>
                  {isClass6Student
                    ? 'Class 6 Question Bank'
                    : isClass7Student
                    ? 'Class 7 Question Bank'
                    : isClass8Student
                    ? 'Class 8 Question Bank'
                    : isClass9Student
                    ? 'Class 9 Question Bank'
                    : isClass10Cbse
                    ? 'Class 10 (CBSE) Question Bank'
                    : isClass10Student
                    ? 'Class 10 (SSLC) Question Bank'
                    : isClass11Student
                    ? 'Class 11 (Plus One) Question Bank'
                    : isClass12Cbse
                    ? 'Class 12 (CBSE) Question Bank'
                    : 'Class 12 (DHSE) Question Bank'}
                </Text>
                <Text style={styles.heroSub}>
                  {isClass6To9Student
                    ? `Kerala State Board (Class ${isClass6Student ? '6' : isClass7Student ? '7' : isClass8Student ? '8' : '9'}) • First Term (Onam), Second Term (Christmas) & Annual Question Papers with Answer Keys.`
                    : isClass10Cbse
                    ? 'CBSE Board Examinations (2013–2026) • Set-wise Official Question Papers & Marking Scheme Solutions.'
                    : isClass10Student
                    ? 'Kerala State Board (SSLC) • Past Board Exams, Model Tests, and Terminal Papers with Verified Keys.'
                    : isClass11Student
                    ? 'Kerala State Board (DHSE Plus One) • Annual Exams, Model Tests, Terminal Papers & Notes.'
                    : isClass12Cbse
                    ? 'CBSE Class 12 Board Examinations (2013–2026) • Set-wise Official Question Papers & Marking Scheme Solutions.'
                    : 'DHSE Kerala State Board • Past Board Exams, Model Tests, and Terminal Papers from 2020 to 2026 with Verified Keys.'}
                </Text>
              </View>

              {/* Interactive Virtual Lab (Plus Two Chemistry — Fees Paid only) */}
              {isClass12Student && <VirtualLabSection />}

              {/* Board / Syllabus Selector for Class 10 & Class 12 (State Board vs CBSE) */}
              {(isClass10Student || isClass12Student) && (
                <View style={styles.boardSwitchWrap}>
                  <Text style={styles.boardSwitchTitle}>Select Syllabus / Board</Text>
                  <View style={styles.boardSwitchRow}>
                    <TouchableOpacity
                      style={[
                        styles.boardSwitchBtn,
                        selectedBoard === 'state' && styles.boardSwitchBtnActive,
                      ]}
                      onPress={() => setSelectedBoard('state')}
                      activeOpacity={0.8}
                    >
                      <Ionicons
                        name="school-outline"
                        size={18}
                        color={selectedBoard === 'state' ? '#fff' : '#334155'}
                      />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.boardSwitchLabel,
                            selectedBoard === 'state' && styles.boardSwitchLabelActive,
                          ]}
                        >
                          {isClass10Student ? 'Kerala SSLC' : 'Kerala DHSE'}
                        </Text>
                        <Text
                          style={[
                            styles.boardSwitchSub,
                            selectedBoard === 'state' && styles.boardSwitchSubActive,
                          ]}
                        >
                          State Syllabus
                        </Text>
                      </View>
                      {selectedBoard === 'state' && (
                        <Ionicons name="checkmark-circle" size={16} color="#fff" />
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.boardSwitchBtn,
                        selectedBoard === 'cbse' && styles.boardSwitchBtnActive,
                      ]}
                      onPress={() => setSelectedBoard('cbse')}
                      activeOpacity={0.8}
                    >
                      <Ionicons
                        name="library-outline"
                        size={18}
                        color={selectedBoard === 'cbse' ? '#fff' : '#334155'}
                      />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.boardSwitchLabel,
                            selectedBoard === 'cbse' && styles.boardSwitchLabelActive,
                          ]}
                        >
                          CBSE Board
                        </Text>
                        <Text
                          style={[
                            styles.boardSwitchSub,
                            selectedBoard === 'cbse' && styles.boardSwitchSubActive,
                          ]}
                        >
                          2013–2026 Sets
                        </Text>
                      </View>
                      {selectedBoard === 'cbse' && (
                        <Ionicons name="checkmark-circle" size={16} color="#fff" />
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* Subject Selector Bar */}
              <View style={styles.sectionTitleRow}>
                <Text style={styles.sectionTitle}>1. Select Subject</Text>
                <Text style={styles.subjectCountHint}>{subjectsList.length} Subjects</Text>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.subjectScroll}
              >
                {subjectsList.map((sub) => {
                  const isSelected = selectedSubjectKey === sub.key;
                  return (
                    <TouchableOpacity
                      key={sub.key}
                      style={[
                        styles.subjectChip,
                        isSelected && { borderColor: sub.color, backgroundColor: sub.color },
                      ]}
                      onPress={() => setSelectedSubjectKey(sub.key)}
                      activeOpacity={0.75}
                    >
                      <View
                        style={[
                          styles.subjectIconCircle,
                          { backgroundColor: isSelected ? 'rgba(255,255,255,0.2)' : sub.bg },
                        ]}
                      >
                        <Ionicons
                          name={getSubjectIonIcon(sub.icon)}
                          size={16}
                          color={isSelected ? '#fff' : sub.color}
                        />
                      </View>
                      <Text
                        style={[
                          styles.subjectChipText,
                          isSelected && { color: '#fff', fontFamily: 'Inter_700Bold' },
                        ]}
                      >
                        {sub.name}
                      </Text>
                      <View
                        style={[
                          styles.paperCountBadge,
                          isSelected ? { backgroundColor: 'rgba(255,255,255,0.3)' } : { backgroundColor: '#E2E8F0' },
                        ]}
                      >
                        <Text
                          style={[
                            styles.paperCountText,
                            isSelected ? { color: '#fff' } : { color: Colors.textSecondary },
                          ]}
                        >
                          {sub.papersCount}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Search & Category Filter Section */}
              <View style={styles.filterSection}>
                <View style={styles.searchBar}>
                  <Ionicons name="search" size={18} color="#94A3B8" />
                  <TextInput
                    style={styles.searchInput}
                    placeholder={
                      isCbseSelected
                        ? 'Search set code (e.g. 65-1, 30-1-1), 2023, Supplementary...'
                        : 'Search year (e.g. 2026), Malayalam, Model...'
                    }
                    placeholderTextColor="#94A3B8"
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    clearButtonMode="while-editing"
                  />
                  {searchQuery.length > 0 && (
                    <TouchableOpacity onPress={() => setSearchQuery('')}>
                      <Ionicons name="close-circle" size={18} color="#94A3B8" />
                    </TouchableOpacity>
                  )}
                </View>

                {/* Category Chips */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.categoryScroll}
                >
                  {activeCategories.map((cat) => {
                    const isActive = selectedCategory === cat.id;
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        style={[styles.categoryChip, isActive && styles.categoryChipActive]}
                        onPress={() => setSelectedCategory(cat.id)}
                      >
                        <Text
                          style={[
                            styles.categoryChipText,
                            isActive && styles.categoryChipTextActive,
                          ]}
                        >
                          {cat.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Papers Listing Header */}
              <View style={styles.listHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons
                    name={getSubjectIonIcon(currentSubject.icon)}
                    size={18}
                    color={currentSubject.color}
                  />
                  <Text style={styles.listHeaderTitle}>{currentSubject.subjectName}</Text>
                </View>
                <Text style={styles.listHeaderCount}>
                  {totalMatchingPapers} {totalMatchingPapers === 1 ? 'Paper' : 'Papers'}
                </Text>
              </View>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Ionicons name="document-text-outline" size={44} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>No Papers Found</Text>
              <Text style={styles.emptySub}>
                No question papers match &ldquo;{searchQuery}&rdquo; in this category. Try searching another year or clear the search.
              </Text>
              <TouchableOpacity
                style={styles.clearSearchBtn}
                onPress={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                }}
              >
                <Text style={styles.clearSearchBtnText}>Show All {currentSubject.subjectName} Papers</Text>
              </TouchableOpacity>
            </View>
          }
          ListFooterComponent={
            <View style={styles.tipCard}>
              <Ionicons name="bulb-outline" size={20} color="#0284C7" />
              <Text style={styles.tipText}>
                <Text style={{ fontFamily: 'Inter_700Bold' }}>Study Tip: </Text>
                Practicing at least 5 years of previous board exams with the official answer keys boosts exam score by over 25%. Tap any button to view and practice offline.
              </Text>
            </View>
          }
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scroll, { paddingBottom: 32 + insets.bottom }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[Colors.primary]}
              tintColor={Colors.primary}
            />
          }
        >
        {/* CASE 1: Student is NOT in Class 10 or Class 12 -> Show Non-PYQ In Preparation Screen */}
        {!hasPyqAccess && (
          <View>
            <View style={styles.nonClass12Banner}>
              <View style={styles.prepBadgeRow}>
                <View style={styles.prepPill}>
                  <Ionicons name="time-outline" size={12} color="#D97706" />
                  <Text style={styles.prepPillText}>IN PREPARATION</Text>
                </View>
                <Text style={styles.prepClassText}>{studentDisplayClass} Curriculum</Text>
              </View>

              <Text style={styles.nonClass12Title}>{studentDisplayClass} Study Materials</Text>
              <Text style={styles.nonClass12Sub}>
                Course notes, chapter formula summaries, and previous years’ question banks curated specifically for{' '}
                <Text style={{ fontFamily: 'Inter_700Bold', color: '#fff' }}>{studentDisplayClass}</Text>{' '}
                are currently being vetted by the EduHome faculty team.
              </Text>
            </View>

            {/* Upcoming Modules Preview */}
            <View style={styles.upcomingHeaderRow}>
              <Text style={styles.upcomingHeaderTitle}>Modules Being Curated</Text>
              <Text style={styles.upcomingHeaderSub}>For {studentDisplayClass}</Text>
            </View>

            <View style={styles.previewCard}>
              <View style={[styles.previewIconBox, { backgroundColor: '#EFF6FF' }]}>
                <Ionicons name="clipboard-outline" size={22} color="#2563EB" />
              </View>
              <View style={styles.previewContent}>
                <View style={styles.previewTitleRow}>
                  <Text style={styles.previewTitle}>Previous Years’ Question Papers (PYQ)</Text>
                  <View style={styles.previewTag}>
                    <Text style={styles.previewTagText}>Question Bank</Text>
                  </View>
                </View>
                <Text style={styles.previewDesc}>
                  Board and terminal question papers with detailed answer keys and marking scheme breakdowns.
                </Text>
                <View style={styles.lockedFootRow}>
                  <Ionicons name="lock-closed-outline" size={12} color={Colors.textMuted} />
                  <Text style={styles.lockedFootText}>Unlocks with next academic release</Text>
                </View>
              </View>
            </View>

            <View style={styles.previewCard}>
              <View style={[styles.previewIconBox, { backgroundColor: '#ECFDF5' }]}>
                <Ionicons name="document-text-outline" size={22} color="#059669" />
              </View>
              <View style={styles.previewContent}>
                <View style={styles.previewTitleRow}>
                  <Text style={styles.previewTitle}>Curated Notes & Formula Sheets</Text>
                  <View style={styles.previewTag}>
                    <Text style={styles.previewTagText}>Syllabus Notes</Text>
                  </View>
                </View>
                <Text style={styles.previewDesc}>
                  High-yield chapter summaries, derivation sheets, and quick revision mind maps.
                </Text>
                <View style={styles.lockedFootRow}>
                  <Ionicons name="lock-closed-outline" size={12} color={Colors.textMuted} />
                  <Text style={styles.lockedFootText}>In Faculty Review</Text>
                </View>
              </View>
            </View>

            <View style={styles.previewCard}>
              <View style={[styles.previewIconBox, { backgroundColor: '#FFFBEB' }]}>
                <Ionicons name="timer-outline" size={22} color="#D97706" />
              </View>
              <View style={styles.previewContent}>
                <View style={styles.previewTitleRow}>
                  <Text style={styles.previewTitle}>Chapter Practice Sets</Text>
                  <View style={styles.previewTag}>
                    <Text style={styles.previewTagText}>Self Evaluation</Text>
                  </View>
                </View>
                <Text style={styles.previewDesc}>
                  Selected high-probability practice questions and model tests for self-assessment.
                </Text>
                <View style={styles.lockedFootRow}>
                  <Ionicons name="lock-closed-outline" size={12} color={Colors.textMuted} />
                  <Text style={styles.lockedFootText}>In Digitization</Text>
                </View>
              </View>
            </View>

            {/* Inspiration Banner */}
            <View style={styles.inspirationBanner}>
              <Text style={styles.inspiText}>Consistent practice today,{'\n'}Board success tomorrow.</Text>
              <Text style={styles.inspiSubText}>EduHome Tuition Center</Text>
            </View>
          </View>
        )}

        {/* CASE 2: Student has access, but Fee is Loading */}
        {hasPyqAccess && feesLoading && (
          <View style={styles.loaderWrap}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loaderText}>Verifying enrollment & fee status...</Text>
          </View>
        )}

        {/* CASE 3: Student has access, but Payment is Pending Verification */}
        {hasPyqAccess && !feesLoading && isFeePending && (
          <View style={styles.pendingVerificationCard}>
            <View style={styles.pendingIconCircle}>
              <Ionicons name="hourglass-outline" size={32} color="#D97706" />
            </View>
            <Text style={styles.pendingCardTitle}>Payment Verification in Progress</Text>
            <Text style={styles.pendingCardSub}>
              Your fee payment confirmation is currently awaiting center admin approval. Your question paper bank will unlock automatically as soon as it is verified.
            </Text>

            <View style={styles.pendingInfoRow}>
              <View style={styles.pendingInfoItem}>
                <Text style={styles.pendingInfoLabel}>Submitted Amount</Text>
                <Text style={styles.pendingInfoVal}>₹{fees?.monthlyFee || fees?.actualDue || 4000}</Text>
              </View>
              <View style={styles.pendingInfoItem}>
                <Text style={styles.pendingInfoLabel}>Target Cycle</Text>
                <Text style={styles.pendingInfoVal}>{fees?.payingMonth || 'Current Month'}</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.pendingViewBtn}
              onPress={() => router.push('/(student)/fees' as any)}
            >
              <Text style={styles.pendingViewBtnText}>View Payment Status in Fees Tab →</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* CASE 4: Student has access, but Fees are UNPAID / DUE -> Show Locked Screen */}
        {hasPyqAccess && !feesLoading && !isFeePaid && !isFeePending && (
          <View style={styles.feeLockedCard}>
            <View style={styles.lockIconCircleBig}>
              <Ionicons name="lock-closed" size={34} color="#DC2626" />
              <View style={styles.lockShieldBadge}>
                <Ionicons name="shield-outline" size={14} color="#fff" />
              </View>
            </View>

            <Text style={styles.feeLockedTitle}>Access Restricted: Fee Pending</Text>
            <Text style={styles.feeLockedSub}>
              Access to the {isClass10Student ? 'Class 10 (SSLC)' : isClass11Student ? 'Class 11 (Plus One)' : 'Class 12'} Previous Year Question Papers & Answer Keys bank is reserved for active enrolled students with cleared tuition fees.
            </Text>

            {/* Fee Due Highlight Box */}
            <View style={styles.dueHighlightBox}>
              <View style={styles.dueHighlightRow}>
                <View>
                  <Text style={styles.dueHighlightLabel}>Outstanding Fee Due</Text>
                  <Text style={styles.dueHighlightAmount}>
                    ₹{fees?.currentDue || fees?.actualDue || fees?.monthlyFee || 4000}
                  </Text>
                </View>
                <View style={styles.dueStatusBadge}>
                  <Text style={styles.dueStatusBadgeText}>
                    {fees?.daysLeft !== undefined && fees.daysLeft <= 0 ? 'OVERDUE' : 'DUE'}
                  </Text>
                </View>
              </View>

              <View style={styles.dueDivider} />

              <View style={styles.dueMetaRow}>
                <Ionicons name="calendar-outline" size={14} color="#64748B" />
                <Text style={styles.dueMetaText}>
                  Due Date: <Text style={{ fontFamily: 'Inter_700Bold', color: '#1E293B' }}>{fees?.dueDate || 'Current Cycle'}</Text>
                </Text>
              </View>
            </View>

            {/* Pay Now Direct Button */}
            <TouchableOpacity
              style={styles.payNowBtn}
              onPress={() => router.push('/(student)/fees' as any)}
              activeOpacity={0.8}
            >
              <Ionicons name="wallet-outline" size={18} color="#fff" />
              <Text style={styles.payNowBtnText}>Pay Fees via UPI to Unlock</Text>
              <Ionicons name="arrow-forward" size={16} color="#fff" />
            </TouchableOpacity>

            <Text style={styles.unlockInstantNotice}>
              ✨ Unlocks automatically in real-time as soon as payment is confirmed.
            </Text>
          </View>
        )}

        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8FAFC' },
  scroll: { paddingHorizontal: 16, paddingTop: 10 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerTitle: { fontSize: 16, fontFamily: 'Inter_800ExtraBold', color: Colors.primary },
  headerSub: { fontSize: 9, fontFamily: 'Inter_600SemiBold', color: Colors.textSecondary, letterSpacing: 0.5 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  classPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  classPillText: { fontSize: 11, fontFamily: 'Inter_600SemiBold', color: Colors.primary },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontSize: 13, fontFamily: 'Inter_700Bold' },

  loaderWrap: {
    paddingVertical: 60,
    alignItems: 'center',
    gap: 12,
  },
  loaderText: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: '#64748B',
  },

  // Non-Class-12 Screen Styles
  nonClass12Banner: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 18,
    marginTop: 6,
    marginBottom: 20,
  },
  prepBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  prepPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(217, 119, 6, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(217, 119, 6, 0.4)',
  },
  prepPillText: { color: '#FCD34D', fontSize: 10, fontFamily: 'Inter_700Bold', letterSpacing: 0.5 },
  prepClassText: { color: '#94A3B8', fontSize: 11, fontFamily: 'Inter_600SemiBold' },
  nonClass12Title: { fontSize: 20, fontFamily: 'Inter_800ExtraBold', color: '#fff', marginBottom: 6 },
  nonClass12Sub: { fontSize: 12, fontFamily: 'Inter_400Regular', color: '#CBD5E1', lineHeight: 18 },

  upcomingHeaderRow: {
    marginBottom: 12,
  },
  upcomingHeaderTitle: { fontSize: 15, fontFamily: 'Inter_700Bold', color: '#0F172A' },
  upcomingHeaderSub: { fontSize: 11, fontFamily: 'Inter_500Medium', color: '#64748B' },

  previewCard: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    marginBottom: 12,
    gap: 12,
  },
  previewIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewContent: { flex: 1 },
  previewTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  previewTitle: { fontSize: 13, fontFamily: 'Inter_700Bold', color: '#1E293B', flex: 1, marginRight: 8 },
  previewTag: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  previewTagText: { fontSize: 10, fontFamily: 'Inter_600SemiBold', color: '#64748B' },
  previewDesc: { fontSize: 12, fontFamily: 'Inter_400Regular', color: '#64748B', lineHeight: 17, marginBottom: 8 },
  lockedFootRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  lockedFootText: { fontSize: 11, fontFamily: 'Inter_500Medium', color: '#94A3B8' },

  inspirationBanner: {
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    padding: 18,
    marginTop: 8,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    alignItems: 'center',
    gap: 4,
  },
  inspiText: { fontSize: 14, fontFamily: 'Inter_700Bold', color: Colors.primary, textAlign: 'center', lineHeight: 20 },
  inspiSubText: { fontSize: 11, fontFamily: 'Inter_500Medium', color: '#64748B' },

  // Fee Locked Screen Styles
  feeLockedCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FEE2E2',
    padding: 24,
    marginTop: 10,
    marginBottom: 20,
    alignItems: 'center',
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  lockIconCircleBig: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    position: 'relative',
  },
  lockShieldBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  feeLockedTitle: { fontSize: 18, fontFamily: 'Inter_800ExtraBold', color: '#1E293B', textAlign: 'center', marginBottom: 8 },
  feeLockedSub: { fontSize: 13, fontFamily: 'Inter_400Regular', color: '#64748B', textAlign: 'center', lineHeight: 19, marginBottom: 20 },

  dueHighlightBox: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    marginBottom: 20,
  },
  dueHighlightRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dueHighlightLabel: { fontSize: 12, fontFamily: 'Inter_500Medium', color: '#64748B' },
  dueHighlightAmount: { fontSize: 24, fontFamily: 'Inter_800ExtraBold', color: '#DC2626', marginTop: 2 },
  dueStatusBadge: {
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  dueStatusBadgeText: { color: '#DC2626', fontSize: 11, fontFamily: 'Inter_800ExtraBold' },
  dueDivider: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 12 },
  dueMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dueMetaText: { fontSize: 12, fontFamily: 'Inter_500Medium', color: '#64748B' },

  payNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    backgroundColor: '#2563EB',
    paddingVertical: 14,
    borderRadius: 12,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  payNowBtnText: { color: '#fff', fontSize: 14, fontFamily: 'Inter_700Bold' },
  unlockInstantNotice: { fontSize: 11, fontFamily: 'Inter_500Medium', color: '#64748B', marginTop: 12, textAlign: 'center' },

  // Pending Verification Screen Styles
  pendingVerificationCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FEF3C7',
    padding: 24,
    marginTop: 10,
    marginBottom: 20,
    alignItems: 'center',
  },
  pendingIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFBEB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  pendingCardTitle: { fontSize: 17, fontFamily: 'Inter_800ExtraBold', color: '#92400E', textAlign: 'center', marginBottom: 8 },
  pendingCardSub: { fontSize: 12, fontFamily: 'Inter_400Regular', color: '#78350F', textAlign: 'center', lineHeight: 18, marginBottom: 18 },
  pendingInfoRow: { flexDirection: 'row', width: '100%', gap: 12, marginBottom: 18 },
  pendingInfoItem: { flex: 1, backgroundColor: '#FEF3C7', padding: 12, borderRadius: 10, alignItems: 'center' },
  pendingInfoLabel: { fontSize: 11, fontFamily: 'Inter_500Medium', color: '#92400E' },
  pendingInfoVal: { fontSize: 16, fontFamily: 'Inter_700Bold', color: '#78350F', marginTop: 2 },
  pendingViewBtn: {
    backgroundColor: '#FFFBEB',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  pendingViewBtnText: { fontSize: 12, fontFamily: 'Inter_700Bold', color: '#B45309' },

  // Class 12 Unlocked Hero Banner Styles
  heroBanner: {
    backgroundColor: '#0F172A',
    borderRadius: 16,
    padding: 18,
    marginTop: 6,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
  },
  heroBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  betaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#2563EB',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  betaBadgeText: { color: '#fff', fontSize: 10, fontFamily: 'Inter_700Bold', letterSpacing: 0.5 },
  feeClearedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  feeClearedPillText: { color: '#34D399', fontSize: 10, fontFamily: 'Inter_700Bold' },
  heroTitle: { fontSize: 20, fontFamily: 'Inter_800ExtraBold', color: '#fff', marginBottom: 6 },
  heroSub: { fontSize: 12, fontFamily: 'Inter_400Regular', color: '#CBD5E1', lineHeight: 18 },

  boardSwitchWrap: { marginBottom: 14 },
  boardSwitchTitle: { fontSize: 13, fontFamily: 'Inter_700Bold', color: '#1E293B', marginBottom: 8 },
  boardSwitchRow: { flexDirection: 'row', gap: 10 },
  boardSwitchBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  boardSwitchBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  boardSwitchLabel: { fontSize: 13, fontFamily: 'Inter_700Bold', color: '#1E293B' },
  boardSwitchLabelActive: { color: '#fff' },
  boardSwitchSub: { fontSize: 10, fontFamily: 'Inter_500Medium', color: '#64748B', marginTop: 1 },
  boardSwitchSubActive: { color: 'rgba(255,255,255,0.85)' },

  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionTitle: { fontSize: 14, fontFamily: 'Inter_700Bold', color: '#1E293B' },
  subjectCountHint: { fontSize: 12, fontFamily: 'Inter_500Medium', color: '#64748B' },

  subjectScroll: { gap: 8, paddingBottom: 14 },
  subjectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  subjectIconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subjectChipText: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: '#334155' },
  paperCountBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  paperCountText: { fontSize: 10, fontFamily: 'Inter_700Bold' },

  filterSection: { marginBottom: 14, gap: 10 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
  },
  searchInput: { flex: 1, fontSize: 13, fontFamily: 'Inter_500Medium', color: '#1E293B' },

  categoryScroll: { gap: 8 },
  categoryChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  categoryChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  categoryChipText: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: '#64748B' },
  categoryChipTextActive: { color: '#fff' },

  listHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    marginBottom: 12,
  },
  listHeaderTitle: { fontSize: 15, fontFamily: 'Inter_700Bold', color: '#0F172A' },
  listHeaderCount: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: Colors.primary },

  sectionWrap: { marginBottom: 20 },
  sectionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionBarTitle: { fontSize: 13, fontFamily: 'Inter_700Bold', color: '#475569', textTransform: 'uppercase', letterSpacing: 0.5 },
  sectionBarBadge: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  sectionBarBadgeText: { fontSize: 11, fontFamily: 'Inter_700Bold', color: '#475569' },

  paperCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 5,
    elevation: 1,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  yearPill: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  yearPillText: { color: '#fff', fontSize: 11, fontFamily: 'Inter_700Bold' },
  cardTitle: { flex: 1, fontSize: 14, fontFamily: 'Inter_700Bold', color: '#1E293B' },

  cardActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  linkBtnQp: { backgroundColor: '#0284C7' },
  linkBtnKey: { backgroundColor: '#16A34A' },
  linkBtnText: { color: '#fff', fontSize: 12, fontFamily: 'Inter_600SemiBold', maxWidth: 180 },

  practiceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  practiceSetCard: {
    width: '48%',
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 6,
  },
  practiceSetText: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: '#1E293B', flex: 1 },
  openPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  openPillText: { fontSize: 10, fontFamily: 'Inter_700Bold', color: Colors.primary },

  emptyCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 30,
    alignItems: 'center',
    gap: 10,
    marginVertical: 12,
  },
  emptyTitle: { fontSize: 16, fontFamily: 'Inter_700Bold', color: '#1E293B' },
  emptySub: { fontSize: 12, fontFamily: 'Inter_400Regular', color: '#64748B', textAlign: 'center', lineHeight: 18 },
  clearSearchBtn: {
    marginTop: 8,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  clearSearchBtnText: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: Colors.primary },

  tipCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#F0F9FF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BAE6FD',
    padding: 14,
    marginTop: 10,
    marginBottom: 20,
  },
  tipText: { flex: 1, fontSize: 12, fontFamily: 'Inter_400Regular', color: '#0369A1', lineHeight: 18 },
});

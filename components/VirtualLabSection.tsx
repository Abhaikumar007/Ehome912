import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Linking,
  Alert,
  Platform,
  Modal,
  ActivityIndicator,
  UIManager,
  NativeModules,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';

let NativeWebView: any = null;
let ScreenOrientation: any = null;
if (Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    NativeWebView = require('react-native-webview').WebView;
  } catch {
    NativeWebView = null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    ScreenOrientation = require('expo-screen-orientation');
  } catch {
    ScreenOrientation = null;
  }
}

function hasNativeWebViewSupport(): boolean {
  if (Platform.OS === 'web' || !NativeWebView) return false;
  try {
    const hasViewManager =
      typeof UIManager.getViewManagerConfig === 'function' &&
      !!UIManager.getViewManagerConfig('RNCWebView');
    const hasNativeMod = !!(NativeModules?.RNCWebView || NativeModules?.RNCWebViewModule);
    return hasViewManager || hasNativeMod;
  } catch {
    return false;
  }
}

const LAB_BASE_URL = 'https://myeduhome.netlify.app/lab';

interface LabExperiment {
  id: string;
  title: string;
  subtitle: string;
  subject: 'chemistry' | 'physics';
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  bg: string;
  url: string;
}

const LAB_EXPERIMENTS: LabExperiment[] = [
  {
    id: 'salt-analysis',
    title: 'Salt Analysis',
    subtitle: 'Qualitative tests, burner & viva',
    subject: 'chemistry',
    icon: 'flask-outline',
    accent: '#0284C7',
    bg: '#E0F2FE',
    url: `${LAB_BASE_URL}/index.html?v=5`,
  },
  {
    id: 'titration',
    title: 'Titration Lab',
    subtitle: 'Acid-base burette & indicators',
    subject: 'chemistry',
    icon: 'beaker-outline',
    accent: '#7C3AED',
    bg: '#EDE9FE',
    url: `${LAB_BASE_URL}/titration/index.html?v=5`,
  },
  {
    id: 'ohms-law',
    title: "Ohm's Law",
    subtitle: 'Circuit, rheostat & V-I graph',
    subject: 'physics',
    icon: 'flash-outline',
    accent: '#D97706',
    bg: '#FEF3C7',
    url: `${LAB_BASE_URL}/physics/ohmslaw/index.html`,
  },
  {
    id: 'convex-lens',
    title: 'Convex Lens',
    subtitle: 'u-v method focal length',
    subject: 'physics',
    icon: 'search-outline',
    accent: '#2563EB',
    bg: '#DBEAFE',
    url: `${LAB_BASE_URL}/physics/convexlens/index.html`,
  },
  {
    id: 'concave-mirror',
    title: 'Concave Mirror',
    subtitle: 'Ray diagram & focal length',
    subject: 'physics',
    icon: 'sunny-outline',
    accent: '#0891B2',
    bg: '#CFFAFE',
    url: `${LAB_BASE_URL}/physics/concavemirror/index.html`,
  },
  {
    id: 'prism',
    title: 'Glass Prism',
    subtitle: 'Minimum deviation & index',
    subject: 'physics',
    icon: 'prism-outline',
    accent: '#4F46E5',
    bg: '#E0E7FF',
    url: `${LAB_BASE_URL}/physics/prism/index.html`,
  },
  {
    id: 'screw-gauge',
    title: 'Screw Gauge',
    subtitle: 'Wire diameter & pitch scale',
    subject: 'physics',
    icon: 'construct-outline',
    accent: '#059669',
    bg: '#D1FAE5',
    url: `${LAB_BASE_URL}/physics/screwgauge/index.html`,
  },
  {
    id: 'simple-pendulum',
    title: 'Simple Pendulum',
    subtitle: 'L-T² graph & gravity (g)',
    subject: 'physics',
    icon: 'timer-outline',
    accent: '#E11D48',
    bg: '#FFE4E6',
    url: `${LAB_BASE_URL}/physics/simplependulum/index.html`,
  },
  {
    id: 'parallelogram',
    title: 'Parallelogram Law',
    subtitle: 'Vector addition of forces',
    subject: 'physics',
    icon: 'git-network-outline',
    accent: '#0D9488',
    bg: '#CCFBF1',
    url: `${LAB_BASE_URL}/physics/parallelogram/index.html`,
  },
];

export function VirtualLabSection() {
  const [activeLab, setActiveLab] = useState<LabExperiment | null>(null);
  const [pendingLab, setPendingLab] = useState<LabExperiment | null>(null);
  const [labLoading, setLabLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // Chemistry labs only for now (Plus Two)
  const visibleLabs = LAB_EXPERIMENTS.filter((lab) => lab.subject === 'chemistry');

  // Lock to landscape while a Virtual Lab is open on mobile, restore portrait on close
  useEffect(() => {
    if (Platform.OS === 'web' || !ScreenOrientation?.lockAsync) return;
    try {
      if (activeLab) {
        ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE)?.catch?.(() => {});
      } else {
        ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP)?.catch?.(() => {});
      }
    } catch {}
    return () => {
      if (activeLab) {
        try {
          ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP)?.catch?.(() => {});
        } catch {}
      }
    };
  }, [activeLab]);

  const openExternal = async (url: string, title: string) => {
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer');
        return;
      }
      await Linking.openURL(url);
    } catch {
      Alert.alert('Unable to Open Lab', `Could not launch ${title}. Please check your internet connection.`);
    }
  };

  const launchLab = async (lab: LabExperiment) => {
    if (Platform.OS === 'web' || hasNativeWebViewSupport()) {
      setLabLoading(true);
      setReloadKey((k) => k + 1);
      setActiveLab(lab);
      return;
    }
    // Graceful fallback for older installed binaries that predate react-native-webview
    await openExternal(lab.url, lab.title);
  };

  const openLab = (lab: LabExperiment) => {
    setPendingLab(lab);
  };

  const confirmStartLab = async () => {
    const lab = pendingLab;
    setPendingLab(null);
    if (lab) {
      await launchLab(lab);
    }
  };

  const handleReload = () => {
    setLabLoading(true);
    setReloadKey((k) => k + 1);
  };

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.titleRow}>
          <View style={styles.iconCircle}>
            <Ionicons name="flask" size={16} color="#1D4ED8" />
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.headingLine}>
              <Text style={styles.heading}>EduHome Virtual Lab</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>MOBILE &amp; PC</Text>
              </View>
            </View>
            <Text style={styles.sub}>Interactive Plus Two Chemistry experiments</Text>
          </View>
        </View>
      </View>

      {/* Chemistry Experiment Cards */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.cardsScroll}
      >
        {visibleLabs.map((lab) => (
          <TouchableOpacity
            key={lab.id}
            style={styles.labCard}
            onPress={() => openLab(lab)}
            activeOpacity={0.78}
          >
            <View style={[styles.labIconBox, { backgroundColor: lab.bg }]}>
              <Ionicons name={lab.icon} size={18} color={lab.accent} />
            </View>
            <Text style={styles.labTitle} numberOfLines={1}>
              {lab.title}
            </Text>
            <Text style={styles.labSub} numberOfLines={2}>
              {lab.subtitle}
            </Text>
            <View style={styles.launchRow}>
              <Text style={[styles.launchText, { color: lab.accent }]}>Start Lab</Text>
              <Ionicons name="play-circle-outline" size={13} color={lab.accent} />
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Beta Disclaimer Modal Before Launching Lab */}
      <Modal
        visible={!!pendingLab}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingLab(null)}
      >
        <View style={styles.betaBackdrop}>
          <View style={styles.betaCard}>
            <View style={styles.betaIconWrap}>
              <Ionicons name="warning-outline" size={26} color="#D97706" />
            </View>
            <View style={styles.betaPill}>
              <Text style={styles.betaPillText}>BETA VERSION</Text>
            </View>
            <Text style={styles.betaTitle}>{pendingLab?.title || 'Virtual Lab'}</Text>
            <Text style={styles.betaMessage}>
              This Virtual Lab is still in Beta mode and may contain mistakes or inaccuracies. Please refer to your original school lab manual and teacher for official procedures and verification.
            </Text>
            <View style={styles.betaActions}>
              <TouchableOpacity
                style={styles.betaCancelBtn}
                onPress={() => setPendingLab(null)}
                activeOpacity={0.8}
              >
                <Text style={styles.betaCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.betaContinueBtn}
                onPress={confirmStartLab}
                activeOpacity={0.8}
              >
                <Text style={styles.betaContinueText}>Continue to Lab</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Full-Screen In-App Virtual Lab Viewer */}
      <Modal
        visible={!!activeLab}
        animationType="fade"
        presentationStyle="fullScreen"
        supportedOrientations={['landscape', 'landscape-left', 'landscape-right', 'portrait']}
        onRequestClose={() => setActiveLab(null)}
        statusBarTranslucent
      >
        <View style={styles.modalRoot}>
          <StatusBar hidden={!!activeLab} />

          <View style={styles.viewerWrap}>
            {activeLab && Platform.OS === 'web' ? (
              <iframe
                key={reloadKey}
                src={activeLab.url}
                title={activeLab.title}
                onLoad={() => setLabLoading(false)}
                style={{
                  width: '100%',
                  height: '100%',
                  border: 'none',
                  backgroundColor: '#FFFFFF',
                }}
                allow="fullscreen"
              />
            ) : activeLab && NativeWebView ? (
              <NativeWebView
                key={reloadKey}
                source={{ uri: activeLab.url }}
                style={{ flex: 1, width: '100%', height: '100%', backgroundColor: '#FFFFFF' }}
                javaScriptEnabled
                domStorageEnabled
                cacheEnabled={false}
                allowsInlineMediaPlayback
                mediaPlaybackRequiresUserAction={false}
                setSupportMultipleWindows={false}
                onLoadEnd={() => setLabLoading(false)}
                onError={() => {
                  setLabLoading(false);
                  Alert.alert(
                    'Connection Error',
                    'Could not load the Virtual Lab. Please check your internet connection and tap reload.'
                  );
                }}
              />
            ) : null}

            {/* Floating minimal controls so 100% of screen is dedicated to the lab */}
            <View style={styles.floatingBar}>
              <TouchableOpacity
                style={styles.floatingExitBtn}
                onPress={() => setActiveLab(null)}
                activeOpacity={0.8}
              >
                <Ionicons name="arrow-back" size={14} color="#FFFFFF" />
                <Text style={styles.floatingExitText}>Exit</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.floatingIconBtn}
                onPress={handleReload}
                activeOpacity={0.8}
                accessibilityLabel="Reload lab"
              >
                <Ionicons name="refresh-outline" size={15} color="#FFFFFF" />
              </TouchableOpacity>
              {activeLab && (
                <TouchableOpacity
                  style={styles.floatingIconBtn}
                  onPress={() => openExternal(activeLab.url, activeLab.title)}
                  activeOpacity={0.8}
                  accessibilityLabel="Open in browser"
                >
                  <Ionicons name="open-outline" size={14} color="#FFFFFF" />
                </TouchableOpacity>
              )}
            </View>

            {labLoading && (
              <View style={styles.loadingOverlay} pointerEvents="none">
                <ActivityIndicator size="large" color="#1D4ED8" />
                <Text style={styles.loadingText}>Loading {activeLab?.title}...</Text>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    padding: 14,
    marginBottom: 16,
    shadowColor: '#1E3A8A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headingLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  heading: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
    color: '#0F172A',
  },
  badge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
    color: '#1D4ED8',
    letterSpacing: 0.4,
  },
  sub: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: '#64748B',
    marginTop: 1,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabBtnActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  tabText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    color: '#334155',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  cardsScroll: {
    gap: 10,
    paddingRight: 4,
  },
  labCard: {
    width: 156,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
  },
  labIconBox: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  labTitle: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
    color: '#0F172A',
    marginBottom: 3,
  },
  labSub: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    color: '#64748B',
    lineHeight: 15,
    minHeight: 30,
  },
  launchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  launchText: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
  },
  modalRoot: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#FFFFFF',
  },
  floatingBar: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 6,
  },
  floatingExitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  floatingExitText: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
    color: '#FFFFFF',
  },
  floatingIconBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerWrap: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#FFFFFF',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    color: '#334155',
  },
  betaBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  betaCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 10,
  },
  betaIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  betaPill: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    marginBottom: 8,
  },
  betaPillText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    color: '#B45309',
    letterSpacing: 0.5,
  },
  betaTitle: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: '#0F172A',
    marginBottom: 8,
    textAlign: 'center',
  },
  betaMessage: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: '#475569',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 18,
  },
  betaActions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  betaCancelBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  betaCancelText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    color: '#475569',
  },
  betaContinueBtn: {
    flex: 1.4,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#1D4ED8',
    alignItems: 'center',
  },
  betaContinueText: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
    color: '#FFFFFF',
  },
});

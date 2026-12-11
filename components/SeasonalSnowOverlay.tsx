import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { isDecemberSeason } from '../constants/seasonalTheme';

interface FlakeConfig {
  x: number;
  size: number;
  opacity: number;
  duration: number;
  startDelay: number;
  color: string;
  sway: number;
}

const FLAKE_CONFIGS: FlakeConfig[] = [
  { x: 0.06, size: 14, opacity: 0.75, duration: 7500, startDelay: 0, color: '#38BDF8', sway: 14 },
  { x: 0.16, size: 11, opacity: 0.65, duration: 9200, startDelay: 1100, color: '#60A5FA', sway: -12 },
  { x: 0.27, size: 16, opacity: 0.7, duration: 8400, startDelay: 2200, color: '#93C5FD', sway: 16 },
  { x: 0.39, size: 12, opacity: 0.65, duration: 9800, startDelay: 600, color: '#38BDF8', sway: -10 },
  { x: 0.51, size: 15, opacity: 0.75, duration: 8100, startDelay: 3100, color: '#2563EB', sway: 12 },
  { x: 0.63, size: 12, opacity: 0.65, duration: 9500, startDelay: 1600, color: '#60A5FA', sway: -14 },
  { x: 0.74, size: 17, opacity: 0.7, duration: 8800, startDelay: 2700, color: '#38BDF8', sway: 15 },
  { x: 0.85, size: 11, opacity: 0.65, duration: 9100, startDelay: 400, color: '#93C5FD', sway: -12 },
  { x: 0.93, size: 14, opacity: 0.7, duration: 8000, startDelay: 3600, color: '#60A5FA', sway: -10 },
  { x: 0.21, size: 10, opacity: 0.55, duration: 10200, startDelay: 4400, color: '#38BDF8', sway: 11 },
  { x: 0.58, size: 13, opacity: 0.6, duration: 9400, startDelay: 4900, color: '#93C5FD', sway: -13 },
  { x: 0.80, size: 12, opacity: 0.6, duration: 8600, startDelay: 5400, color: '#2563EB', sway: 10 },
];

/**
 * Clean, lag-free blue & white snowfall overlay (December only).
 * Fades each flake smoothly in and out so nothing ever piles up at the bottom.
 */
export function SeasonalSnowOverlay() {
  const active = useMemo(() => isDecemberSeason(), []);
  const { width, height } = useWindowDimensions();
  const anims = useRef(FLAKE_CONFIGS.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    if (!active) return;

    const loops: Animated.CompositeAnimation[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];

    anims.forEach((val, idx) => {
      const cfg = FLAKE_CONFIGS[idx];
      val.setValue(0);
      const timer = setTimeout(() => {
        const loop = Animated.loop(
          Animated.timing(val, {
            toValue: 1,
            duration: cfg.duration,
            easing: Easing.linear,
            useNativeDriver: true,
          })
        );
        loops.push(loop);
        loop.start();
      }, cfg.startDelay);
      timers.push(timer);
    });

    return () => {
      timers.forEach((t) => clearTimeout(t));
      loops.forEach((l) => l.stop());
    };
  }, [active, anims]);

  if (!active) return null;

  return (
    <View style={styles.overlay} pointerEvents="none">
      {FLAKE_CONFIGS.map((cfg, idx) => {
        const translateY = anims[idx].interpolate({
          inputRange: [0, 1],
          outputRange: [-30, height + 30],
        });
        const translateX = anims[idx].interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [0, cfg.sway, 0],
        });
        const opacity = anims[idx].interpolate({
          inputRange: [0, 0.1, 0.85, 1],
          outputRange: [0, cfg.opacity, cfg.opacity, 0],
        });
        const rotate = anims[idx].interpolate({
          inputRange: [0, 1],
          outputRange: ['0deg', idx % 2 === 0 ? '360deg' : '-360deg'],
        });

        return (
          <Animated.View
            key={idx}
            style={[
              styles.flakeWrap,
              {
                left: cfg.x * width,
                opacity,
                transform: [{ translateY }, { translateX }, { rotate }],
              },
            ]}
          >
            <Ionicons name="snow" size={cfg.size} color={cfg.color} />
          </Animated.View>
        );
      })}
    </View>
  );
}

/**
 * Clean Blue & White layered gradient December banner for Home screens.
 */
export function DecemberGreetingStrip() {
  const active = useMemo(() => isDecemberSeason(), []);
  const [dismissed, setDismissed] = useState(false);

  if (!active || dismissed) return null;

  return (
    <View style={styles.card}>
      {/* Layered blue-to-white winter gradient backdrop */}
      <View style={styles.gradBandTop} />
      <View style={styles.gradBandMid} />
      <View style={styles.gradDecorSnow}>
        <Ionicons name="snow" size={56} color="rgba(37, 99, 235, 0.08)" />
      </View>

      <View style={styles.cardContent}>
        <Image
          source={require('../assets/santa-sleigh.gif')}
          style={styles.santaThumb}
          resizeMode="contain"
        />

        <View style={{ flex: 1 }}>
          <View style={styles.editionPill}>
            <Ionicons name="sparkles" size={10} color="#1D4ED8" />
            <Text style={styles.editionPillText}>DECEMBER EDITION</Text>
          </View>
          <Text style={styles.bannerTitle}>Happy Christmas</Text>
          <Text style={styles.bannerSub}>
            Stay focused, stay warm &amp; keep shining in your exams.
          </Text>
        </View>

        <TouchableOpacity
          onPress={() => setDismissed(true)}
          style={styles.closeBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel="Dismiss seasonal greeting"
        >
          <Ionicons name="close" size={16} color="#64748B" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
    overflow: 'hidden',
  },
  flakeWrap: {
    position: 'absolute',
    top: 0,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    marginBottom: 14,
    overflow: 'hidden',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  gradBandTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '55%',
    backgroundColor: '#DBEAFE',
    opacity: 0.7,
  },
  gradBandMid: {
    position: 'absolute',
    top: '35%',
    left: 0,
    right: 0,
    height: '35%',
    backgroundColor: '#EFF6FF',
    opacity: 0.8,
  },
  gradDecorSnow: {
    position: 'absolute',
    right: 18,
    bottom: -12,
  },
  cardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  santaThumb: {
    width: 112,
    height: 64,
  },
  badgeCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#2563EB',
    borderWidth: 2,
    borderColor: '#93C5FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    marginBottom: 4,
  },
  editionPillText: {
    fontSize: 9.5,
    fontFamily: 'Inter_700Bold',
    color: '#1D4ED8',
    letterSpacing: 0.5,
  },
  bannerTitle: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
    color: '#0F172A',
  },
  bannerSub: {
    fontSize: 11.5,
    fontFamily: 'Inter_500Medium',
    color: '#334155',
    marginTop: 2,
  },
  closeBtn: {
    alignSelf: 'flex-start',
    padding: 4,
  },
});

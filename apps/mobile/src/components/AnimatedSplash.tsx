import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { ANKLE, DOWN, FAR_OFFSET, FLOOR, FOOT, HEAD, SEG, SPLASH_BOX, SPLASH_COLORS as COLORS, UP } from '../lib/splashFigure';
import { fonts } from '../theme';

const native = Platform.OS !== 'web';
type Seg = { length: number; width: number };

/** Hueso con punta redonda que gira en su base; los hijos se ubican en su extremo. */
function Bone({ seg, from, to, t, color, left, top, children }: {
  seg: Seg; from: number; to: number; t: Animated.Value; color: string;
  /** Centro de la articulación, en coordenadas del padre. */
  left: number; top: number; children?: ReactNode;
}) {
  const w = seg.width;
  const rotate = t.interpolate({ inputRange: [0, 1], outputRange: [`${from}deg`, `${to}deg`] });
  return (
    <Animated.View style={{ position: 'absolute', left: left - w / 2, top: top - w / 2, width: w, height: w, transform: [{ rotate }] }}>
      <View style={{ position: 'absolute', left: 0, top: -seg.length, width: w, height: seg.length + w, borderRadius: w / 2, backgroundColor: color }} />
      {children}
    </Animated.View>
  );
}

/** Extremo de un hueso, en las coordenadas de su articulación. */
const tip = (s: Seg) => ({ left: s.width / 2, top: s.width / 2 - s.length });
/** Giro respecto del hueso padre. */
const rel = (part: keyof typeof DOWN, parent: keyof typeof DOWN) => ({ from: DOWN[part] - DOWN[parent], to: UP[part] - UP[parent] });

function Arm({ t, color }: { t: Animated.Value; color: string }) {
  return (
    <Bone seg={SEG.upperArm} {...rel('upperArm', 'torso')} t={t} color={color} {...tip(SEG.torso)}>
      <Bone seg={SEG.forearm} {...rel('forearm', 'upperArm')} t={t} color={color} {...tip(SEG.upperArm)} />
    </Bone>
  );
}

function Body({ t, far }: { t: Animated.Value; far?: boolean }) {
  const color = far ? COLORS.far : COLORS.ink;
  const x = ANKLE.x + (far ? FAR_OFFSET : 0);
  return (
    <>
      <View style={{ position: 'absolute', left: x - FOOT.back, top: FLOOR.y - FOOT.height, width: FOOT.length, height: FOOT.height, borderRadius: FOOT.height / 2, backgroundColor: color }} />
      <Bone seg={SEG.shank} from={DOWN.shank} to={UP.shank} t={t} color={color} left={x} top={ANKLE.y}>
        <Bone seg={SEG.thigh} {...rel('thigh', 'shank')} t={t} color={color} {...tip(SEG.shank)}>
          {/* El tronco lejano no se pinta: solo sostiene el brazo de atrás. */}
          <Bone seg={SEG.torso} {...rel('torso', 'thigh')} t={t} color={far ? 'transparent' : color} {...tip(SEG.thigh)}>
            {far ? null : (
              <View style={{ position: 'absolute', left: SEG.torso.width / 2 - HEAD.radius, top: SEG.torso.width / 2 - SEG.torso.length - HEAD.distance - HEAD.radius, width: HEAD.radius * 2, height: HEAD.radius * 2, borderRadius: HEAD.radius, backgroundColor: color }} />
            )}
            <Arm t={t} color={color} />
          </Bone>
        </Bone>
      </Bone>
    </>
  );
}

/**
 * Pantalla de carga animada. Toma el relevo del splash nativo en la misma pose, hace dos sentadillas
 * (el suelo se llena con cada una) y sigue repitiendo si la app aún no está lista. Con "reducir movimiento"
 * queda quieta y se va en cuanto la app carga.
 */
export function AnimatedSplash({ ready, fontsLoaded, onDone }: { ready: boolean; fontsLoaded: boolean; onDone: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  const floor = useRef(new Animated.Value(0)).current;
  const brand = useRef(new Animated.Value(0)).current;
  const grow = useRef(new Animated.Value(1)).current; // el splash nativo limita el tamaño; aquí ya puede crecer
  const fade = useRef(new Animated.Value(1)).current;
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    let alive = true;
    const to = (v: Animated.Value, toValue: number, duration: number, easing = Easing.inOut(Easing.cubic)) =>
      Animated.timing(v, { toValue, duration, easing, useNativeDriver: native });
    const run = (a: Animated.CompositeAnimation) => new Promise<void>((r) => a.start(() => r()));
    const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    const rise = (progress: number) =>
      Animated.parallel([to(t, 1, 560, Easing.out(Easing.back(1.3))), to(floor, progress, 560, Easing.out(Easing.cubic))]);

    (async () => {
      const still = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
      if (still) {
        floor.setValue(1);
        brand.setValue(1);
      } else {
        await pause(140);
        await run(Animated.parallel([rise(0.5), to(grow, 1.35, 700)]));
        await run(to(t, 0, 480));
        await run(Animated.parallel([rise(1), to(brand, 1, 420)]));
        await pause(320);
      }
      while (alive && !readyRef.current) {
        if (still) await pause(100);
        else {
          await run(to(t, 0, 620));
          await run(rise(1));
          await pause(120);
        }
      }
      if (!alive) return;
      await run(to(fade, 0, still ? 1 : 240));
      if (alive) doneRef.current();
    })();
    return () => {
      alive = false;
    };
  }, [t, floor, brand, grow, fade]);

  const slide = floor.interpolate({ inputRange: [0, 1], outputRange: [-FLOOR.width, 0] });
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.root, { opacity: fade }]}
      onLayout={() => void SplashScreen.hideAsync().catch(() => undefined)}
      accessible
      accessibilityLabel="MiPauta, cargando"
    >
      <StatusBar style="dark" />
      <Animated.View style={[styles.box, { transform: [{ scale: grow }] }]}>
        <View style={styles.floor}>
          <Animated.View style={[styles.floorFill, { transform: [{ translateX: slide }] }]} />
        </View>
        <Body t={t} far />
        <Body t={t} />
        {fontsLoaded ? (
          <Animated.View
            style={[styles.brand, { opacity: brand, transform: [{ translateY: brand.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}
          >
            <Text style={styles.brandText} allowFontScaling={false}>MiPauta</Text>
          </Animated.View>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: COLORS.signal, alignItems: 'center', justifyContent: 'center' },
  box: { width: SPLASH_BOX, height: SPLASH_BOX },
  floor: { position: 'absolute', left: FLOOR.x, top: FLOOR.y, width: FLOOR.width, height: FLOOR.height, borderRadius: FLOOR.height / 2, backgroundColor: COLORS.track, overflow: 'hidden' },
  floorFill: { width: FLOOR.width, height: FLOOR.height, borderRadius: FLOOR.height / 2, backgroundColor: COLORS.ink },
  brand: { position: 'absolute', left: -40, right: -40, top: FLOOR.y + 22, alignItems: 'center' },
  brandText: { fontFamily: fonts.display, fontSize: 44, lineHeight: 52, color: COLORS.ink },
});

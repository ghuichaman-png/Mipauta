import { NavigationBar } from 'expo-navigation-bar';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import {
  cycles,
  easeBack,
  easeInOut,
  figurePaths,
  liquidPath,
  NATIVE_SPLASH,
  repDepth,
  seg,
  SPLASH_COLORS as COLORS,
  STAGE,
  TIMING,
  TRACK,
} from '../lib/splashFigure';
import { BRAND, COUNT, DE_3, DIGITS, DONE, LOADING, PERCENT } from '../lib/splashGlyphs';

// La animación parte en el mismo cuadro que la imagen nativa: un fundido entre ambas mostraría dos figuras.
SplashScreen.setOptions({ duration: 0, fade: false });

const AnimatedPath = Animated.createAnimatedComponent(Path);

const LAST_REP = TIMING.start + TIMING.reps * TIMING.rep;
/** Pausa entre la última repetición y el telón (en ella se lee "LISTO"). */
const HOLD = TIMING.end - LAST_REP;

type Token = { cmd: string; nums: number[] };
const tokens = (d: string): Token[] =>
  (d.match(/[A-Z][^A-Z]*/g) ?? []).map((c) => ({ cmd: c[0]!, nums: c.slice(1).split(' ').filter(Boolean).map(Number) }));
const LABEL = {
  loading: { width: LOADING.width, d: tokens(LOADING.d) },
  done: { width: DONE.width, d: tokens(DONE.d) },
  percent: { width: PERCENT.width, d: tokens(PERCENT.d) },
  digits: DIGITS.map((g) => ({ width: g.width, d: tokens(g.d) })),
};

/** "CARGANDO 33%" o "LISTO", centrado. `percent` = -1 para "LISTO". */
function labelPath(percent: number) {
  'worklet';
  const parts =
    percent < 0
      ? [LABEL.done]
      : [LABEL.loading, ...String(percent).split('').map((c) => LABEL.digits[Number(c)]!), LABEL.percent];
  let x = STAGE.width / 2 - parts.reduce((sum, g) => sum + g.width, 0) / 2;
  let out = '';
  for (const g of parts) {
    for (const { cmd, nums } of g.d) {
      out += cmd + nums.map((v, i) => (i % 2 === 0 ? Math.round((v + x) * 100) / 100 : v)).join(' ');
    }
    x += g.width;
  }
  return out;
}

/** Franja del lienzo que se redibuja sola: así cada cuadro repinta poca superficie. */
const band = (y: number, height: number) => ({
  width: STAGE.width,
  height,
  viewBox: `0 ${y} ${STAGE.width} ${height}`,
  style: { position: 'absolute' as const, left: 0, top: y },
});

function Count({ index, done, t }: { index: number; done: SharedValue<number>; t: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const at = TIMING.start + (index + 1) * TIMING.rep;
    return {
      opacity: done.value === index + 1 ? 1 : 0,
      transform: [{ scale: 0.6 + 0.4 * easeBack(seg(t.value, at, at + 0.25)) }],
    };
  });
  // La caja está centrada en la base del número (338, 600), desde donde crece.
  return (
    <Animated.View style={[styles.count, style]}>
      <Svg width={100} height={200} viewBox="288 500 100 200">
        <Path d={COUNT[index]} fill={COLORS.white} />
      </Svg>
    </Animated.View>
  );
}

/**
 * Pantalla de carga animada. Toma el relevo del splash nativo en el mismo cuadro, hace tres sentadillas con barra
 * que llenan la marca y sube como un telón. Si la app aún no está lista, sigue haciendo sentadillas con la marca
 * llena. Con "reducir movimiento": marca llena y figura quieta, y se va en cuanto la app carga.
 * Todo el movimiento corre en el hilo de interfaz, así que no se traba mientras la app carga en JavaScript.
 */
export function AnimatedSplash({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const still = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const cover = Math.max(width / STAGE.width, height / STAGE.height); // cubre la pantalla, como "slice" en SVG

  const running = useSharedValue(false);
  const isReady = useSharedValue(ready);
  const t = useSharedValue(0); // segundos de la secuencia principal, hasta TIMING.end
  const clock = useSharedValue(0); // sigue corriendo siempre: ola y temblor
  const extra = useSharedValue(-1); // segundos dentro de una sentadilla de espera; -1 = no hay
  const sinceRep = useSharedValue(10); // segundos desde la última sentadilla de espera terminada
  const out = useSharedValue(0); // telón, 0..1

  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const finish = useRef(() => doneRef.current()).current;

  useEffect(() => {
    isReady.value = ready;
    if (still && ready) finish();
  }, [ready, still, isReady, finish]);

  useFrameCallback(({ timeSincePreviousFrame }) => {
    if (!running.value || out.value >= 1) return;
    const dt = Math.min(0.05, (timeSincePreviousFrame ?? 0) / 1000);
    clock.value += dt;
    if (t.value < TIMING.end) {
      t.value = Math.min(TIMING.end, t.value + dt);
      return;
    }
    sinceRep.value += dt;
    if (extra.value < 0 && !isReady.value) extra.value = 0;
    if (extra.value >= 0) {
      const before = extra.value;
      extra.value = before + dt;
      if (before < TIMING.rep && extra.value >= TIMING.rep) sinceRep.value = extra.value - TIMING.rep;
      if (extra.value < TIMING.rep) return;
      if (!isReady.value) {
        extra.value -= TIMING.rep;
        return;
      }
      if (extra.value < TIMING.rep + HOLD) return;
    }
    out.value = Math.min(1, out.value + dt / TIMING.curtain);
    if (out.value >= 1) scheduleOnRN(finish);
  }, !still);

  const scene = useDerivedValue(() => {
    const c = cycles(t.value);
    const waiting = extra.value >= 0;
    const depthAt = (back: number) =>
      waiting ? repDepth((extra.value - back) / TIMING.rep) : cycles(t.value - back).depth;
    const depth = depthAt(0);
    const splash = waiting ? Math.exp(-sinceRep.value * 4.5) : c.splash;
    const shake = splash > 0.3 ? Math.sin(clock.value * 90) * 1.6 * splash : 0;
    return {
      ...figurePaths(depth, (depth - depthAt(0.03)) / 0.03, shake),
      liquid: liquidPath(still ? 1 : c.level, 2.5 + 6 * c.splash, clock.value * 7),
    };
  });
  const done = useDerivedValue(() => cycles(t.value).done);
  const percent = useDerivedValue(() => {
    const finished = extra.value >= 0 ? extra.value >= TIMING.rep : t.value > TIMING.done;
    return finished && isReady.value ? -1 : Math.round(cycles(t.value).level * 100);
  });

  const curtainStyle = useAnimatedStyle(() => {
    const o = easeInOut(out.value);
    const radius = 40 * Math.sin(Math.PI * o);
    return { borderBottomLeftRadius: radius, borderBottomRightRadius: radius, transform: [{ translateY: -height * o }] };
  });
  const stageStyle = useAnimatedStyle(() => {
    const grow = easeInOut(seg(t.value, 0, TIMING.grow));
    return { transform: [{ scale: NATIVE_SPLASH.scale + (cover - NATIVE_SPLASH.scale) * grow }] };
  });
  const labelStyle = useAnimatedStyle(() => ({ opacity: seg(t.value, 0.1, TIMING.grow) }));
  const de3Style = useAnimatedStyle(() => ({ opacity: done.value > 0 ? 1 : 0 }));

  const liquid = useAnimatedProps(() => ({ d: scene.value.liquid }));
  const label = useAnimatedProps(() => ({ d: labelPath(percent.value) }));
  const shadow = useAnimatedProps(() => ({ d: scene.value.shadow }));
  const speed = useAnimatedProps(() => ({ d: scene.value.speed, strokeOpacity: scene.value.speedOpacity }));
  const limbs = useAnimatedProps(() => ({ d: scene.value.limbs }));
  const torso = useAnimatedProps(() => ({ d: scene.value.torso }));
  const joints = useAnimatedProps(() => ({ d: scene.value.joints }));
  const rod = useAnimatedProps(() => ({ d: scene.value.rod }));
  const plates = useAnimatedProps(() => ({ d: scene.value.plates }));
  const shine = useAnimatedProps(() => ({ d: scene.value.shine }));

  // Deja pintar el primer cuadro antes de quitar la imagen nativa y echar a andar el reloj.
  function onLayout() {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        void SplashScreen.hideAsync().catch(() => undefined);
        running.value = true;
      }),
    );
  }

  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} accessible accessibilityLabel="MiPauta, cargando">
      <StatusBar style="dark" />
      <NavigationBar style="dark" />
      <Animated.View style={[StyleSheet.absoluteFill, styles.curtain, curtainStyle]}>
        <Animated.View style={[styles.stage, stageStyle]}>
          <Svg {...band(150, 102)}>
            {/* Recortan las letras, que no se mueven, y se dibuja el líquido: Android no repinta un recorte animado. */}
            <Defs>
              <ClipPath id="letras-mi">
                <Path d={BRAND.mi} />
              </ClipPath>
              <ClipPath id="letras-pauta">
                <Path d={BRAND.pauta} />
              </ClipPath>
            </Defs>
            <Path d={BRAND.mi + BRAND.pauta} fill="none" stroke={COLORS.ink} strokeWidth={2.2} strokeOpacity={0.5} />
            <G clipPath="url(#letras-mi)">
              <AnimatedPath animatedProps={liquid} fill={COLORS.white} />
            </G>
            <G clipPath="url(#letras-pauta)">
              <AnimatedPath animatedProps={liquid} fill={COLORS.ink} />
            </G>
          </Svg>
          <Animated.View style={[StyleSheet.absoluteFill, labelStyle]}>
            <Svg {...band(262, 28)}>
              <AnimatedPath animatedProps={label} fill={COLORS.ink} />
            </Svg>
          </Animated.View>
          <Svg {...band(340, 340)}>
            <Rect {...TRACK} rx={3} fill={COLORS.ink} fillOpacity={0.18} />
            <AnimatedPath animatedProps={speed} fill="none" stroke={COLORS.white} strokeWidth={3} strokeLinecap="round" />
            <AnimatedPath animatedProps={shadow} fill={COLORS.ink} fillOpacity={0.16} />
            <AnimatedPath animatedProps={limbs} fill={COLORS.ink} />
            <AnimatedPath animatedProps={torso} fill={COLORS.ink} />
            <AnimatedPath animatedProps={joints} fill={COLORS.white} stroke={COLORS.ink} strokeWidth={3} />
            <AnimatedPath animatedProps={rod} fill="none" stroke={COLORS.ink} strokeWidth={8} strokeLinecap="round" />
            <AnimatedPath animatedProps={plates} fill={COLORS.ink} />
            <AnimatedPath animatedProps={shine} fill={COLORS.white} fillOpacity={0.35} />
          </Svg>
          {COUNT.map((_, i) => (
            <Count key={i} index={i} done={done} t={t} />
          ))}
          <Animated.View style={[StyleSheet.absoluteFill, de3Style]}>
            <Svg {...band(610, 24)}>
              <Path d={DE_3} fill={COLORS.ink} />
            </Svg>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  curtain: { backgroundColor: COLORS.signal, overflow: 'hidden' },
  stage: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: STAGE.width,
    height: STAGE.height,
    marginLeft: -STAGE.width / 2,
    marginTop: -STAGE.height / 2,
  },
  count: { position: 'absolute', left: 288, top: 500, width: 100, height: 200 },
});

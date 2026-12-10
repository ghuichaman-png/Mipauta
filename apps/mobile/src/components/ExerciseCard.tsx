import { SENSATIONS, type Sensation } from '@app/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { doseParts } from '../lib/dose';
import type { CompletionRow, ItemRow } from '../lib/queries';
import { fonts, spacing, useTheme } from '../theme';
import { EvaScale } from './EvaScale';
import { MediaThumb, type ThumbTone } from './MediaThumb';
import { SensationChips } from './SensationChips';
import { Button, Text, TextField } from './ui';

export type CardState = 'hecho' | 'no_pude' | 'siguiente' | 'pendiente';

const HEIGHT = { now: 136, done: 112, todo: 100 } as const;

function summary(c: CompletionRow): string {
  const labels = (c.sensations ?? []).map((s) => SENSATIONS.find((x) => x.value === s)?.label).filter(Boolean);
  const parts = [c.pain !== null ? `EVA ${c.pain}` : null, labels.length ? labels.join(', ') : null].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Sin sensación registrada';
}

/**
 * Franja de ejercicio de "Sesión de hoy", a todo el ancho: hecho (apagada, dosis en verde, sello),
 * ahora (señal, más alta, con el registro de sensación debajo) y pendiente. El medio va a la derecha, fundido con la franja.
 */
export function ExerciseCard({
  item,
  state,
  completion,
  saving,
  onOpen,
  onSave,
  onSkip,
}: {
  item: ItemRow;
  state: CardState;
  completion?: CompletionRow;
  saving: boolean;
  onOpen: () => void;
  onSave: (v: { pain: number | null; sensations: Sensation[]; note: string }) => void;
  onSkip: (v: { pain: number | null; sensations: Sensation[]; note: string }) => void;
}) {
  const { c, isDark } = useTheme();
  const [pain, setPain] = useState<number | null>(null);
  const [sensations, setSensations] = useState<Sensation[]>([]);
  const [note, setNote] = useState('');
  const values = { pain, sensations, note };

  const kind: ThumbTone = state === 'siguiente' ? 'now' : state === 'pendiente' ? 'todo' : 'done';
  const dose = doseParts(item);
  const bg = kind === 'now' ? c.signal : kind === 'done' ? c.surface : isDark ? c.surface2 : c.bg;
  const fg = kind === 'now' ? c.onSignal : kind === 'done' ? c.textSoft : c.text;
  const doseColor = state === 'hecho' ? c.goText : state === 'no_pude' ? c.textSoft : fg;
  const height = HEIGHT[kind === 'now' ? 'now' : kind === 'done' ? 'done' : 'todo'];
  const thumbW = Math.round((height * 4) / 3);
  const stampColor = state === 'hecho' ? c.goText : c.onWarnSoft;
  const stampLabel = state === 'hecho' ? 'Hecho' : state === 'no_pude' ? 'No pude' : null;
  const done = state === 'hecho' || state === 'no_pude';

  const a11y = [
    `Ver detalle de ${item.exercise.title}`,
    dose.big,
    state === 'hecho' ? 'Hecho' : state === 'no_pude' ? 'No pude' : state === 'siguiente' ? 'Ahora' : 'Pendiente',
  ].join(', ');

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={a11y}
        onPress={onOpen}
        style={[
          styles.strip,
          { height, backgroundColor: bg, borderBottomColor: c.bg },
          kind === 'todo' && !isDark && { borderTopWidth: 2, borderTopColor: c.surface2 },
        ]}
      >
        <MediaThumb
          exercise={item.exercise}
          height={height}
          tone={kind}
          fadeInto={bg}
          style={[styles.thumb, { width: thumbW }]}
        />
        <View style={[styles.text, { marginRight: Math.round(thumbW * 0.55) }]}>
          <Text variant={kind === 'now' ? 'displayXl' : 'displayLg'} color={doseColor}>{dose.big}</Text>
          <Text variant="titleMd" color={fg} numberOfLines={kind === 'now' ? 2 : 1} style={{ fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 19 }}>
            {item.exercise.title}
          </Text>
          {kind === 'now' ? (
            <Text variant="labelSm" color={fg}>Ahora</Text>
          ) : done && completion ? (
            <Text variant="labelSm" color={fg} numberOfLines={1}>{summary(completion)}</Text>
          ) : null}
        </View>
        {stampLabel ? (
          <View style={[styles.stamp, { borderColor: stampColor, right: thumbW - 28 }]} pointerEvents="none">
            <Text variant="labelSm" color={stampColor} style={{ fontFamily: fonts.bodyBold }}>{stampLabel}</Text>
          </View>
        ) : null}
      </Pressable>

      {state === 'siguiente' ? (
        <View style={[styles.panel, { backgroundColor: c.surface }]}>
          {item.exercise.execution_hint ? (
            <Text variant="bodyMd" color={c.textSoft}>{item.exercise.execution_hint}</Text>
          ) : null}
          <EvaScale value={pain} onChange={setPain} disabled={saving} />
          <SensationChips value={sensations} onChange={setSensations} disabled={saving} />
          <TextField
            label="Nota para tu tratante (opcional)"
            value={note}
            onChangeText={setNote}
            maxLength={280}
            editable={!saving}
            placeholder="Ej. Sentí mejor control en la última serie"
          />
          <Text variant="labelSm" color={c.textSoft}>No escribas nombres ni datos personales</Text>
          <Button label="Guardar sensación" onPress={() => onSave(values)} loading={saving} />
          <Button label="No pude hacerlo" kind="secondary" onPress={() => onSkip(values)} disabled={saving} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { overflow: 'hidden', justifyContent: 'center', borderBottomWidth: 2 },
  thumb: { position: 'absolute', right: 0, top: 0 },
  text: { paddingLeft: spacing.pageMargin, gap: 2, justifyContent: 'center' },
  stamp: {
    position: 'absolute',
    top: 12,
    borderWidth: 2,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 1,
    transform: [{ rotate: '-5deg' }],
  },
  panel: { padding: spacing.pageMargin, gap: spacing.md },
});

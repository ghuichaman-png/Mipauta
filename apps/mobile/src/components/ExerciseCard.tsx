import { formatDose, SENSATIONS, type Sensation } from '@app/shared';
import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { CompletionRow, ItemRow } from '../lib/queries';
import { colors, radius, spacing } from '../theme';
import { EvaScale } from './EvaScale';
import { SensationChips } from './SensationChips';
import { Button, Card, Text, TextField } from './ui';

export type CardState = 'hecho' | 'no_pude' | 'siguiente' | 'pendiente';

function Badge({ state }: { state: CardState }) {
  if (state === 'siguiente') return null;
  const done = state === 'hecho';
  const label = state === 'hecho' ? 'Hecho' : state === 'no_pude' ? 'No pude' : 'Pendiente';
  const bg = done ? colors.successContainer : state === 'no_pude' ? colors.warningContainer : colors.surfaceLow;
  const fg = done ? colors.onSuccessContainer : state === 'no_pude' ? colors.onWarningContainer : colors.onSurfaceVariant;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]} accessibilityRole="text">
      <MaterialIcons name={done ? 'check-circle' : state === 'no_pude' ? 'info' : 'radio-button-unchecked'} size={15} color={fg} />
      <Text variant="labelSm" color={fg}>{label}</Text>
    </View>
  );
}

function summary(c: CompletionRow): string {
  const labels = (c.sensations ?? []).map((s) => SENSATIONS.find((x) => x.value === s)?.label).filter(Boolean);
  const parts = [c.pain !== null ? `EVA ${c.pain}` : null, labels.length ? labels.join(', ') : null].filter(Boolean);
  return parts.length ? `Sensación registrada: ${parts.join(' · ')}` : 'Sin sensación registrada';
}

/** Tarjeta de ejercicio de "Hoy". El "Siguiente" se expande con el registro de sensación. */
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
  const [pain, setPain] = useState<number | null>(null);
  const [sensations, setSensations] = useState<Sensation[]>([]);
  const [note, setNote] = useState('');
  const expanded = state === 'siguiente';
  const values = { pain, sensations, note };

  return (
    <Card style={expanded ? styles.active : undefined}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ver detalle de ${item.exercise.title}`}
        onPress={onOpen}
        style={styles.header}
      >
        <View style={{ flex: 1, gap: spacing.xs }}>
          {expanded ? <Text variant="labelSm" color={colors.primary}>Siguiente ejercicio</Text> : null}
          <Text variant={expanded ? 'titleLg' : 'titleMd'}>{item.exercise.title}</Text>
          <Text variant="monoMd" color={colors.onSurfaceVariant}>{formatDose(item)}</Text>
        </View>
        <Badge state={state} />
      </Pressable>

      {state === 'hecho' || state === 'no_pude' ? (
        completion ? <Text variant="bodyMd" color={colors.onSurfaceVariant} style={{ marginTop: spacing.sm }}>{summary(completion)}</Text> : null
      ) : null}

      {expanded ? (
        <View style={{ gap: spacing.md, marginTop: spacing.md }}>
          {item.exercise.execution_hint ? (
            <Text variant="bodyMd" color={colors.onSurfaceVariant}>{item.exercise.execution_hint}</Text>
          ) : null}
          <View style={styles.divider} />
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
          <Text variant="labelSm" color={colors.onSurfaceVariant}>No escribas nombres ni datos personales</Text>
          <Button label="Guardar sensación" onPress={() => onSave(values)} loading={saving} />
          <Button label="No pude hacerlo" kind="secondary" onPress={() => onSkip(values)} disabled={saving} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  active: { borderColor: colors.primary, borderWidth: 2 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  divider: { height: 1, backgroundColor: colors.outlineVariant },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
});

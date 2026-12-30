import type { Sensation } from '@app/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { PAIN_DETAILS_OVER, REASONS, reasonNote, type Reason } from '../lib/cierre';
import { spacing, TOUCH, useTheme } from '../theme';
import { Chip } from './Chip';
import { EvaScale } from './EvaScale';
import { SensationChips } from './SensationChips';
import { Sheet } from './Sheet';
import { Button, Text, TextField } from './ui';

export type Feedback = { pain: number | null; sensations: Sensation[]; note: string };
/** faltan: hay series sin marcar. cierre: ya quedó hecho, se pregunta cómo le fue. no_pude: motivo. */
export type FinishStep = 'faltan' | 'cierre' | 'no_pude';

/** Hoja al terminar un ejercicio. Primero solo el dolor; sensación y nota, si las quiere o si dolió más de 5. */
export function FinishSheet({
  step, title, missing, initial, saving, error, onFinish, onSave, onSkip, onClose,
}: {
  step: FinishStep | null;
  title: string;
  missing: string | null;
  initial: Feedback;
  saving: boolean;
  error: string | null;
  onFinish: () => void;
  onSave: (v: Feedback) => void;
  onSkip: (v: Feedback) => void;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const [pain, setPain] = useState(initial.pain);
  const [sensations, setSensations] = useState(initial.sensations);
  const [note, setNote] = useState(initial.note);
  const [open, setOpen] = useState(initial.sensations.length > 0 || initial.note !== '');
  const [reason, setReason] = useState<Reason | null>(null);
  const [detail, setDetail] = useState('');
  const empty = pain === null && sensations.length === 0 && !note.trim();

  const privacy = <Text variant="labelSm" color={c.textSoft}>No escribas nombres ni datos personales</Text>;
  const alert = error ? <Text variant="bodyMd" color={c.hotText} accessibilityRole="alert">{error}</Text> : null;

  return (
    <Sheet visible={step !== null} onClose={saving ? () => undefined : onClose}>
      {step === 'faltan' ? (
        <>
          <View style={{ gap: 6 }}>
            <Text variant="displaySm" accessibilityRole="header">{missing}</Text>
            <Text variant="bodyMd" color={c.textSoft}>¿Terminaste el ejercicio igual?</Text>
          </View>
          {alert}
          <Button label="Sí, terminé" onPress={onFinish} loading={saving} />
          <Button label="Seguir con el ejercicio" kind="secondary" onPress={onClose} disabled={saving} />
        </>
      ) : null}

      {step === 'cierre' ? (
        <>
          <View style={{ gap: 6 }}>
            <Text variant="displayMd" accessibilityRole="header">¡Listo!</Text>
            <Text variant="bodyMd" color={c.textSoft}>{title}</Text>
          </View>
          <EvaScale value={pain} onChange={setPain} disabled={saving} />
          {open || (pain ?? 0) > PAIN_DETAILS_OVER || sensations.length > 0 || note !== '' ? (
            <>
              <SensationChips value={sensations} onChange={setSensations} disabled={saving} />
              <TextField
                label="Nota para tu tratante (opcional)"
                value={note}
                onChangeText={setNote}
                maxLength={280}
                editable={!saving}
                placeholder="Ej. Sentí mejor control en la última serie"
              />
              {privacy}
            </>
          ) : (
            <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={styles.more}>
              <Text variant="labelLg" style={styles.link}>+ Agregar sensación o nota</Text>
            </Pressable>
          )}
          {alert}
          <Button
            label={empty ? 'Seguir sin responder' : 'Guardar y seguir'}
            kind={empty ? 'secondary' : 'primary'}
            onPress={() => (empty ? onClose() : onSave({ pain, sensations, note }))}
            loading={saving}
          />
        </>
      ) : null}

      {step === 'no_pude' ? (
        <>
          <View style={{ gap: 6 }}>
            <Text variant="displaySm" accessibilityRole="header">No pasa nada</Text>
            <Text variant="bodyMd" color={c.textSoft}>Tu tratante lo verá en tu registro.</Text>
          </View>
          <View style={{ gap: spacing.sm }}>
            <Text variant="labelLg">¿Qué pasó? (opcional)</Text>
            <View style={styles.wrap} accessibilityRole="radiogroup">
              {REASONS.map((r) => (
                <Chip key={r} role="radio" label={r} on={reason === r} onPress={() => setReason(reason === r ? null : r)} disabled={saving} />
              ))}
            </View>
          </View>
          {reason === 'Me dolió' ? <EvaScale value={pain} onChange={setPain} disabled={saving} /> : null}
          {reason === 'Otro motivo' ? (
            <>
              <TextField label="Cuéntanos (opcional)" value={detail} onChangeText={setDetail} maxLength={200} editable={!saving} />
              {privacy}
            </>
          ) : null}
          {alert}
          <Button
            label="Guardar"
            onPress={() => onSkip({ pain: reason === 'Me dolió' ? pain : null, sensations: [], note: reasonNote(reason, detail) })}
            loading={saving}
          />
          <Button label="Volver al ejercicio" kind="secondary" onPress={onClose} disabled={saving} />
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  more: { minHeight: TOUCH, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { textDecorationLine: 'underline' },
});

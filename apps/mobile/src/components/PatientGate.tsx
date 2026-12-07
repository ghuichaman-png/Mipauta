import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { formatLongDate } from '../lib/dates';
import { usePatient, type PatientState } from '../lib/patientData';
import type { Snapshot } from '../lib/queries';
import { colors, spacing } from '../theme';
import { Button, Card, Screen, Text } from './ui';

function Message({ title, body, onRetry }: { title: string; body?: string; onRetry?: () => void }) {
  const { refreshing, reload } = usePatient();
  return (
    <Screen onRefresh={reload} refreshing={refreshing}>
      <Card style={{ gap: spacing.sm, marginTop: spacing.xl }}>
        <Text variant="titleLg">{title}</Text>
        {body ? <Text variant="bodyMd" color={colors.onSurfaceVariant}>{body}</Text> : null}
      </Card>
      {onRetry ? <Button label="Reintentar" onPress={onRetry} /> : null}
    </Screen>
  );
}

function messageFor(state: PatientState): { title: string; body?: string } | null {
  switch (state.status) {
    case 'inactive':
      return {
        title: 'Tu pauta terminó, consulta a tu tratante',
        body: 'Si tu tratante te dio un código nuevo, desvincula este celular desde la pestaña Pauta y vuelve a vincularlo.',
      };
    case 'noPlan':
      if (state.reason === 'notStarted' && state.startDate) {
        return { title: 'Tu pauta aún no comienza', body: `Empieza el ${formatLongDate(state.startDate).toLowerCase()}.` };
      }
      if (state.reason === 'ended') return { title: 'Tu pauta terminó, consulta a tu tratante' };
      return { title: 'Aún no tienes una pauta vigente', body: 'Consulta a tu tratante.' };
    default:
      return null;
  }
}

/** Resuelve carga/errores/estados sin pauta; si hay pauta vigente entrega el snapshot. */
export function PatientGate({ children }: { children: (s: Snapshot) => ReactNode }) {
  const { state, reload } = usePatient();
  if (state.status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (state.status === 'error') {
    return (
      <Message
        title="No pudimos cargar tu pauta"
        body="Revisa tu conexión a internet e inténtalo de nuevo."
        onRetry={() => void reload()}
      />
    );
  }
  const msg = messageFor(state);
  if (msg) return <Message {...msg} />;
  if (state.status !== 'ready') return null;
  return <>{children(state.snapshot)}</>;
}

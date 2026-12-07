import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { KEYS } from './secureKeys';

export const DEFAULT_REMINDER = { hour: 19, minute: 0 } as const;
const CHANNEL = 'recordatorio';
// Texto fijo y sin datos clínicos (se ve en la pantalla de bloqueo).
const BODY = 'Es hora de tu pauta de ejercicios';

export type ReminderTime = { hour: number; minute: number };

export function configureNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export async function getReminderTime(): Promise<ReminderTime | null> {
  const raw = await SecureStore.getItemAsync(KEYS.reminderTime);
  if (!raw) return null;
  const [h, m] = raw.split(':').map(Number);
  return Number.isInteger(h) && Number.isInteger(m) ? { hour: h!, minute: m! } : null;
}

export async function requestReminderPermission(): Promise<boolean> {
  try {
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export async function cancelReminder(): Promise<void> {
  try {
    const id = await SecureStore.getItemAsync(KEYS.reminderId);
    if (id) await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    /* noop */
  }
  await SecureStore.deleteItemAsync(KEYS.reminderId);
}

/** Programa (o reprograma) la notificación local diaria. Devuelve false si falta el permiso. */
export async function scheduleDailyReminder(time: ReminderTime = DEFAULT_REMINDER): Promise<boolean> {
  try {
    if (!(await requestReminderPermission())) return false;
    await cancelReminder();
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: 'Recordatorio diario',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    const id = await Notifications.scheduleNotificationAsync({
      content: { title: 'KinePulso', body: BODY },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: time.hour,
        minute: time.minute,
        channelId: CHANNEL,
      },
    });
    await SecureStore.setItemAsync(KEYS.reminderId, id);
    await SecureStore.setItemAsync(KEYS.reminderTime, `${time.hour}:${time.minute}`);
    return true;
  } catch {
    return false;
  }
}

export function formatTime(t: ReminderTime): string {
  return `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;
}

// Claves de expo-secure-store (solo [A-Za-z0-9._-]). Nada de esto va a AsyncStorage ni a logs.
export const KEYS = {
  deviceEmail: 'kp_device_email',
  devicePassword: 'kp_device_password',
  pinHash: 'kp_pin_hash',
  pinSalt: 'kp_pin_salt',
  pinFails: 'kp_pin_fails',
  pinLockedUntil: 'kp_pin_locked_until',
  /** Eligió no usar PIN ("Ahora no" o lo quitó en Mi pauta). */
  pinOptOut: 'kp_pin_optout',
  reminderTime: 'kp_reminder_time',
  reminderId: 'kp_reminder_id',
} as const;

# Fases y protocolos (paquete 2 del panel de profesionales)

## Protocolos (`/protocolos`)
- Un protocolo tiene nombre, descripción y fases en orden; cada fase tiene semanas sugeridas y sus ejercicios con dosis y días
  (mismo armador que la pauta). Tablas `protocols`, `protocol_phases`, `protocol_items` (migración 0012).
- Lo leen todos los roles del equipo (jefatura no ve la sección en el menú). Lo crea un kinesiólogo, coordinación o administración;
  lo edita quien lo creó (kinesiólogo) o coordinación/administración (`private.can_edit_protocol`). Sin borrar: se archiva.
- Borrar una fase borra sus ejercicios; las pautas que salieron de ella conservan el protocolo (`plans.protocol_id`).

## Siguiente fase (ficha del paciente)
- "Siguiente fase" parte de una copia de la pauta vigente (o la última) o de una fase de protocolo, y deja ajustar series, dosis,
  pausa y días de cada ejercicio, o sacarlo. Término sugerido: semanas de la fase, o el largo de la pauta copiada.
- Reglas (`checkNextPhase` en `lib/planChanges.ts`): no antes de hoy; no encima de una pauta ya programada; si empieza dentro de la
  vigente, esta termina el día antes (desde ayer, o hoy si ya registró hoy). La pauta nueva guarda `protocol_id` y `protocol_phase_id`.
- También aparece para un paciente sin pautas si hay protocolos.

## Otros
- Reportes: tabla "Por protocolo" (protocolo de la pauta más reciente del período) y columna "Protocolo" en el CSV.
- Nuevo paciente: la zona o lesión sugiere las ya usadas y los nombres de protocolos, para escribirlas igual.
- Al acortar una pauta se borran las versiones de ejercicios que iban a empezar después del nuevo término (nunca rigieron),
  y la ficha no las muestra.

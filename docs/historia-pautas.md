# Historia de las pautas (paquete 1 del panel de profesionales)

Un cambio en la pauta vale desde una fecha y no reescribe lo ya registrado.

## Reglas
- Cada ejercicio de una pauta (`plan_items`) vale entre `active_from` y `active_until` (null = inicio / fin de su pauta).
- **Editar días o dosis** de un ejercicio con historia (días pasados o registros): se crea una versión nueva desde hoy
  (o mañana, si el paciente ya lo registró hoy) con `replaces_id` hacia la anterior, y la anterior se cierra el día antes.
  Solo notas, o un ejercicio que aún no empieza y sin registros: se edita tal cual.
- **Quitar** un ejercicio con historia lo termina (ayer, u hoy si ya lo registró hoy). Sin historia, se borra.
- **Agregar** un ejercicio a una pauta ya empezada: vale desde hoy (los días anteriores no cuentan como omitidos).
- **Fechas de la pauta**: se puede alargar o terminar (desde ayer en adelante, nunca antes del último registro);
  el inicio solo cambia si aún no empieza; no se cruza con otra pauta. Una pauta terminada no se edita.
- La app del paciente solo registra un ejercicio dentro de su vigencia (RLS) y en "Mi pauta" no muestra lo terminado
  ni la versión de mañana mientras la de hoy sigue vigente.

## Qué cuenta ahora
- Adherencia, rachas y alertas reúnen todas las pautas de la ventana, no solo la vigente.
- "Sin registro" solo se alerta si hay una pauta vigente hoy.
- La adherencia de 14 días mira hasta hoy; una pauta terminada deja de sumar sesiones.
- Ficha: "Historia del tratamiento" con una tarjeta por pauta (adherencia, sesiones, EVA) y adherencia por semana
  desde el inicio. Se puede abrir cualquier pauta (`?pauta=<id>`); las terminadas son solo lectura.
- Reportes: cuentan las pautas anteriores del período y a los dados de alta que tuvieron sesiones en él
  ("Pacientes activos" sigue contando solo activos). El CSV agrega la columna "Dado de alta".

Lógica en `apps/web/src/lib/planChanges.ts` y `treatmentHistory.ts`, con tests.

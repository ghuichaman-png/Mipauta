# Paquete 3: cerrar el ciclo de seguimiento

Qué agrega y por qué. Migración `supabase/migrations/0013_cierre_ciclos.sql`.

## Alertas que guardan qué se hizo

- Al marcar una alerta como revisada se elige qué se hizo: lo contacté, ajusté la pauta, lo veo en el próximo control o no requiere acción, con una nota opcional de hasta 280 caracteres (`alert_reviews.action` y `alert_reviews.note`).
- En la bandeja, con "Ver revisadas", cada alerta muestra lo que se hizo.
- Motivo: hasta ahora "revisada" no decía nada; en una auditoría o al cambiar de tratante no se sabía si alguien llamó al paciente.

## Dos alertas nuevas (`packages/shared/src/clinical.ts`)

- **Adherencia baja:** en los últimos 7 días cerrados (sin contar hoy) tenía 3 o más sesiones programadas y hizo menos de la mitad. Cuenta desde que vinculó el celular y desde el inicio de la pauta vigente. No sale si ya hay una alerta "sin registro". Una por semana.
- **Dolor en alza:** el dolor máximo de los últimos 3 días con registro sube cada vez, sube 2 o más en total y termina en EVA 4 o más, todavía bajo el umbral de la alerta de dolor. Avisa antes de que llegue a la alerta de dolor alto.
- Ambas aparecen en la bandeja, en el inicio y en la lista de pacientes.

## Umbral de dolor por paciente

- En la ficha, "Alerta de dolor desde": EVA 3 a 10; vacío vuelve al valor del servicio (6). Pensado para pacientes con dolor de base que saltaban todos los días (`patients.pain_alert_min`).
- La alerta aguda sigue saliendo desde EVA 7, o desde el umbral si es mayor.

## Técnica medida con la cámara

- La ficha muestra, por ejercicio, lo que midió la cámara del celular en las últimas 5 sesiones: % de repeticiones con rango completo, rango alcanzado, tiempos de ida y vuelta, cambio de velocidad dentro de la serie y las correcciones más repetidas. Con detalle por sesión.
- Solo aparece si hay mediciones. Lee `completions.camera_metrics`, que ya guardaba la app del paciente.

## Registro de cambios

- `audit_log` existía sin uso. Ahora lo escriben triggers de base de datos (no las acciones del panel), así queda también lo que se cambie desde otro lado: pautas creadas, cambios de fechas, ejercicios agregados, cambiados (con la dosis anterior y desde cuándo), terminados o quitados, reasignaciones, alta y reactivación, umbral de dolor, celular vinculado y alertas revisadas.
- Cada línea guarda quién la hizo (nombre del equipo) y cuándo. La ficha muestra los últimos 50.
- Lo pueden leer kinesiólogo, coordinador y admin de pacientes que ya pueden ver. Nadie puede escribirlo ni borrarlo desde el panel.

## Arreglos

- **Cumplimiento semanal:** si se cambiaba de pauta a mitad de semana, los días anteriores salían como "Descanso". Ahora salen con lo que hizo el paciente.
- **Reportes, por protocolo:** cada sesión cuenta para el protocolo de la pauta de su ejercicio. Un paciente que pasó de fase aparece en ambos protocolos. La fila del paciente y los totales no cambian.

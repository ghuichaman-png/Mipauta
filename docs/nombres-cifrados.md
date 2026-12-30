# Nombres de pacientes cifrados

El tratante puede anotar un nombre e inicial ("Oscar M.") para reconocer a sus pacientes. El nombre se cifra en su
navegador; la base guarda solo texto ilegible y cada persona ve únicamente los nombres que ella anotó.

## Cómo funciona
- `name_keys`: una llave AES-256 aleatoria por integrante, envuelta con otra derivada de su contraseña
  (PBKDF2-SHA-256, 600.000 iteraciones). `patient_names`: nombres cifrados con AES-GCM, atados al id del paciente.
- Al ingresar, la misma contraseña abre la llave. Queda en ese navegador (IndexedDB, no exportable) hasta cerrar sesión,
  hasta que ingrese otra persona o tras una hora sin uso. Después, el panel pide la contraseña para volver a mostrarlos.
- Si la contraseña se restablece, el panel pide la anterior. Sin ella hay que empezar de nuevo: se pierden los nombres,
  no las pautas ni los registros.
- Al reasignar un paciente se borra el nombre que tenía el tratante anterior; el nuevo escribe el suyo.
- La búsqueda por nombre corre en el navegador: el nombre no va en la URL ni al servidor.

## Límites
- Cifrado no es anónimo: sigue siendo un dato personal. Requiere política de privacidad actualizada e informar al paciente.
- La protección depende de la contraseña. Quien la sepa puede ver los nombres. El servicio de ingreso la recibe al
  iniciar sesión (como en cualquier sitio), aunque no la guarda en claro.
- No protege un equipo con virus o con la sesión abierta y desatendida (menos de una hora).
- El sistema rechaza números y correos, pero no puede impedir que alguien escriba un apellido completo.

## Antes de publicar
1. Validación legal del centro y de `/privacidad`.
2. Aplicar la migración 0010 en Supabase **antes** de publicar el panel (sin ella el panel sigue mostrando solo códigos).
3. Fusionar la rama `nombres-cifrados` en `main`.

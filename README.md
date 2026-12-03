# App de seguimiento de ejercicios

Monorepo (npm workspaces):

- `packages/shared`: tipos y lógica de programación/adherencia.
- `supabase/migrations`: esquema SQL y políticas RLS. `supabase/tests` los prueba con PGlite.
- `apps/web`: panel web del equipo (Next.js).

## Cómo correr

```
npm install
npm test            # tests de todos los workspaces
npm run typecheck
cp .env.example apps/web/.env.local   # y completar con valores reales
npm run dev -w apps/web
```

Los pacientes se identifican solo por código (`TRX-0142`) y etiqueta de condición; no se guardan datos personales.

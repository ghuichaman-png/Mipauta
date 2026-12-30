import { BODY_REGIONS, CAMERA_KEYS, CAMERA_PRESETS } from '@app/shared';
import Link from 'next/link';
import { chipClasses, Icon, buttonClasses, Input } from '@/components/ui';
import type { ExerciseRow } from '@/lib/db';
import { getCurrentMember } from '@/lib/currentMember';
import { MEDIA_BUCKET } from '@/lib/storage';
import { createClient } from '@/lib/supabase/server';
import { ExerciseCard } from './ExerciseCard';
import { geminiEnabled } from '@/lib/gemini';
import { ExerciseForm } from './ExerciseForm';

type SearchParams = Promise<{ q?: string; zona?: string; nuevo?: string; inactivos?: string; camara?: string }>;

function href(p: { q?: string; zona?: string; inactivos?: string }) {
  const sp = new URLSearchParams();
  if (p.q) sp.set('q', p.q);
  if (p.zona) sp.set('zona', p.zona);
  if (p.inactivos) sp.set('inactivos', '1');
  const s = sp.toString();
  return s ? `/biblioteca?${s}` : '/biblioteca';
}

// El análisis de un video corre como acción de esta página y puede tardar.
export const maxDuration = 300;

export default async function BibliotecaPage({ searchParams }: { searchParams: SearchParams }) {
  const { q = '', zona = '', nuevo, inactivos, camara } = await searchParams;
  const supabase = await createClient();
  const member = await getCurrentMember(supabase);
  const canCreate = member?.role !== 'jefatura';
  const camera = CAMERA_KEYS.find((k) => k === camara);

  if (nuevo && canCreate) {
    return (
      <div className="flex flex-col gap-gutter-lg">
        <Link href="/biblioteca" className="inline-flex min-h-10 items-center gap-1 self-start text-label-md text-on-surface-variant hover:text-on-surface">
          <Icon name="arrow_back" size={16} />
          Biblioteca
        </Link>
        <h1 className="font-headline text-headline-lg max-sm:text-[40px] text-on-surface">Crear ejercicio</h1>
        <ExerciseForm key={camera ?? 'nuevo'} camera={camera} cancelHref="/biblioteca" fromVideo={geminiEnabled()} />
      </div>
    );
  }

  const { data } = await supabase.from('exercises').select('*').eq('active', !inactivos).order('title');
  const needle = q.trim().toLowerCase();
  const exercises = ((data ?? []) as ExerciseRow[]).filter(
    (e) =>
      (!zona || e.body_region === zona) &&
      (!needle || e.title.toLowerCase().includes(needle) || (e.body_region ?? '').toLowerCase().includes(needle)),
  );

  // Miniaturas: solo imágenes subidas, con URL firmada de 1 hora.
  const imagePaths = exercises.filter((e) => e.media_type === 'image' && e.storage_path).map((e) => e.storage_path as string);
  const thumbs = new Map<string, string>();
  if (imagePaths.length) {
    const { data: signed } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrls(imagePaths, 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) thumbs.set(s.path, s.signedUrl);
  }

  return (
    <div className="flex max-w-6xl flex-col gap-gutter-lg">
      <header className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg max-sm:text-[40px] text-on-surface">Biblioteca de ejercicios</h1>
          <p className="text-body-md text-on-surface-variant">Selecciona ejercicios validados para armar y programar pautas domiciliarias.</p>
        </div>
        {canCreate && (
          <Link href="/biblioteca?nuevo=1" className={buttonClasses('primary')}>
            <Icon name="add" />
            Crear ejercicio
          </Link>
        )}
      </header>

      {canCreate && !inactivos && (
        <section aria-labelledby="con-camara" className="flex flex-col gap-gutter-sm rounded-lg border border-outline-variant p-gutter-md">
          <h2 id="con-camara" className="flex items-center gap-gutter-sm text-title-md text-on-surface">
            <Icon name="photo_camera" />
            Crear un ejercicio con revisión por cámara
          </h2>
          <p className="text-body-md text-on-surface-variant">La app cuenta las repeticiones y avisa por voz. Elige el movimiento y ajusta la dosis, el recorrido y el ritmo.</p>
          <div className="flex flex-wrap gap-gutter-sm">
            {CAMERA_KEYS.map((k) => (
              <Link key={k} href={`/biblioteca?nuevo=1&camara=${k}`} className={chipClasses(false)}>
                {CAMERA_PRESETS[k].title}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section aria-label="Filtros de biblioteca" className="flex flex-wrap items-center justify-between gap-gutter-md">
        <form action="/biblioteca" className="relative flex w-full items-center md:w-80">
          <Icon name="search" className="pointer-events-none absolute left-3 z-10 text-on-surface-variant" />
          <Input type="search" name="q" defaultValue={q} aria-label="Buscar ejercicio" placeholder="Buscar por nombre o zona..." className="pl-11" />
          {zona && <input type="hidden" name="zona" value={zona} />}
          {inactivos && <input type="hidden" name="inactivos" value="1" />}
        </form>
        <div role="group" aria-label="Filtrar por zona corporal" className="flex flex-wrap items-center gap-gutter-sm">
          <Link href={href({ q, inactivos })} className={chipClasses(!zona)}>
            Todos
          </Link>
          {BODY_REGIONS.map((r) => (
            <Link key={r} href={href({ q, zona: r, inactivos })} className={chipClasses(zona === r)}>
              {r}
            </Link>
          ))}
        </div>
      </section>

      <section aria-label="Catálogo de ejercicios" className="grid grid-cols-1 items-stretch gap-gutter-md md:grid-cols-2 xl:grid-cols-3">
        {exercises.map((e) => (
          <ExerciseCard key={e.id} exercise={e} thumbUrl={e.storage_path ? thumbs.get(e.storage_path) : null} />
        ))}
        {exercises.length === 0 && (
          <p className="col-span-full rounded-lg border-2 border-dashed border-outline-variant p-gutter-xl text-center text-body-md text-on-surface-variant">
            {inactivos ? 'No hay ejercicios desactivados.' : 'No hay ejercicios que coincidan. Crea el primero con «Crear ejercicio».'}
          </p>
        )}
      </section>

      <footer>
        <Link href={href({ q, zona, inactivos: inactivos ? undefined : '1' })} className="inline-flex min-h-10 items-center text-label-md text-on-surface-variant underline underline-offset-4 hover:text-on-surface hover:no-underline">
          {inactivos ? 'Ver ejercicios activos' : 'Ver desactivados'}
        </Link>
      </footer>
    </div>
  );
}

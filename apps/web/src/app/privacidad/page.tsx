import type { ReactNode } from 'react';
import { Card } from '@/components/ui';

export const metadata = { title: 'Política de privacidad · MiPauta' };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-gutter-sm">
      <h2 className="text-title-lg text-on-surface">{title}</h2>
      {children}
    </section>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5 text-body-md text-on-surface-variant">
      {items.map((i) => (
        <li key={i}>{i}</li>
      ))}
    </ul>
  );
}

const P = ({ children }: { children: ReactNode }) => <p className="text-body-md text-on-surface-variant">{children}</p>;

export default function PrivacidadPage() {
  const isDraft = process.env.NEXT_PUBLIC_PRIVACY_DRAFT !== 'false';
  return (
    <main className="min-h-screen">
      <div className="on-signal bg-signal px-gutter-lg py-gutter-lg text-on-signal sm:px-gutter-xl">
        <div className="mx-auto flex w-full max-w-2xl items-end">
          <p className="font-display text-display-lg max-sm:text-[56px]">MiPauta</p>
        </div>
      </div>
      <div className="flex justify-center p-gutter-lg">
      <Card className="flex w-full max-w-2xl flex-col gap-gutter-lg p-gutter-xl">
        {isDraft && (
          <p role="note" className="rounded-btn-sm bg-warning-container px-gutter-md py-gutter-sm text-label-md text-on-warning-container">
            Borrador — validar con asesoría legal del centro
          </p>
        )}
        <h1 className="font-headline text-display-md text-on-surface">Política de privacidad de MiPauta</h1>
        <P>
          MiPauta es una herramienta de seguimiento de ejercicios en el hogar. Esta política explica, en palabras simples, qué datos se
          tratan y cómo se cuidan.
        </P>

        <Section title="Quién es responsable">
          <P>
            El responsable del tratamiento de los datos es el centro de salud que usa MiPauta: Unidad de Kinesiología. MiPauta es la
            herramienta que ese centro utiliza para acompañar a sus pacientes.
          </P>
        </Section>

        <Section title="Qué datos se tratan">
          <List
            items={[
              'Del paciente: un código seudónimo (TRX) asignado por el centro, la zona o lesión en términos generales, la pauta de ejercicios, los registros de cumplimiento, la escala de dolor (EVA), las sensaciones y las notas opcionales que el paciente escriba.',
              'Si el tratante lo anota: el nombre de pila o la inicial del paciente, para reconocerlo en su lista. Se cifra en el navegador del tratante antes de guardarse y solo esa persona puede leerlo, con su contraseña. El resto del equipo ve únicamente el código.',
              'Si el paciente usa la revisión de técnica con cámara: solo las cifras de cada serie (repeticiones, puntaje, ángulos, tiempos y errores detectados). Es opcional.',
              'Del equipo clínico: nombre, correo y rol. Si crea un ejercicio a partir de un video propio, ese video se envía a Gemini, de Google, para analizarlo, y la copia se borra al terminar. Son videos del equipo, nunca de pacientes.',
            ]}
          />
        </Section>

        <Section title="Qué datos NO se recolectan">
          <List
            items={[
              'No se recolecta nombre completo, RUT, teléfono, correo, fotos, videos ni ubicación del paciente.',
              'No hay publicidad ni rastreo.',
            ]}
          />
        </Section>

        <Section title="Permisos del celular">
          <List
            items={[
              'Cámara: para leer el código QR que entrega el tratante y, si tú lo eliges, para revisar tu técnica mientras haces un ejercicio. La imagen se analiza en tu propio celular: no se graba, no se guarda y no se envía a nadie.',
              'Para analizar el movimiento, el celular descarga un componente desde servidores de Google y jsDelivr. Como en cualquier descarga, esos servidores ven la dirección IP de tu conexión, pero no reciben tu imagen ni tus datos de tratamiento.',
              'Notificaciones: son locales, se programan en el propio celular para recordarte tus ejercicios.',
              'PIN: es opcional. Si decides usarlo, queda guardado solo en tu celular y puedes quitarlo cuando quieras desde la app.',
            ]}
          />
        </Section>

        <Section title="Dónde se almacenan">
          <P>
            Los datos se guardan en Supabase, en la región de São Paulo (Brasil), con cifrado en tránsito y en reposo.
          </P>
        </Section>

        <Section title="Quién accede">
          <P>
            Acceden el profesional tratante y la coordinación del centro. La jefatura ve únicamente información agregada.
          </P>
        </Section>

        <Section title="Conservación y eliminación">
          <P>
            Los datos se conservan mientras dura el tratamiento. Al dar de alta al paciente, o si lo solicita a su tratante, se pueden
            eliminar.
          </P>
        </Section>

        <Section title="Tus derechos">
          <P>
            Según la Ley 19.628 y la Ley 21.719 de Chile, puedes solicitar acceso, rectificación, supresión, oposición y portabilidad de
            tus datos. Estos derechos se ejercen a través del centro de salud.
          </P>
        </Section>

        <Section title="Contacto">
          <P>
            Unidad de Kinesiología:{' '}
            <a href="mailto:medfisicayrehabilitacionhpm@gmail.com" className="break-all text-on-surface underline">
              medfisicayrehabilitacionhpm@gmail.com
            </a>
          </P>
        </Section>

        <p className="text-label-sm text-on-surface-variant">Última actualización: 30 de diciembre de 2026.</p>
      </Card>
      </div>
    </main>
  );
}

'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, Card, Icon, Input, Textarea } from '@/components/ui';
import { addPhase, createProtocol, deletePhase, reorderPhases, setProtocolActive, updatePhase, updateProtocol } from './actions';

type Result = { ok: true } | { ok: false; errors: Record<string, string> };

function useAction() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  async function run(fn: () => Promise<Result>, after?: () => void) {
    setPending(true);
    setErrors({});
    const r = await fn();
    setPending(false);
    if (!r.ok) {
      setErrors(r.errors);
      return false;
    }
    after?.();
    router.refresh();
    return true;
  }
  return { pending, errors, run };
}

function FormError({ msg }: { msg?: string }) {
  return msg ? (
    <p role="alert" className="text-label-sm text-error-ink">
      {msg}
    </p>
  ) : null;
}

/** Nuevo protocolo: nombre y descripción; después se arman sus fases. */
export function NewProtocolForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { pending, errors, run } = useAction();

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    let id = '';
    const ok = await run(async () => {
      const r = await createProtocol(fd);
      if (r.ok) id = r.id;
      return r;
    });
    if (ok && id) router.push(`/protocolos/${id}`);
  }

  if (!open) {
    return (
      <Button icon="add" onClick={() => setOpen(true)} className="self-start">
        Nuevo protocolo
      </Button>
    );
  }
  return (
    <Card className="flex max-w-xl flex-col gap-gutter-md">
      <form onSubmit={onSubmit} className="flex flex-col gap-gutter-md">
        <Input label="Nombre" name="name" required minLength={3} maxLength={80} placeholder="Rodilla post LCA" error={errors.name} />
        <Textarea
          label="Descripción (opcional)"
          name="description"
          rows={2}
          maxLength={500}
          hint="Para quién es y de dónde sale, por ejemplo el protocolo del servicio."
          error={errors.description}
        />
        <FormError msg={errors._form} />
        <div className="flex gap-gutter-sm">
          <Button type="submit" disabled={pending}>
            {pending ? 'Creando…' : 'Crear y armar fases'}
          </Button>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
        </div>
      </form>
    </Card>
  );
}

/** Nombre, descripción y estado del protocolo (solo quien puede editarlo). */
export function ProtocolHeader({ id, name, description, active }: { id: string; name: string; description: string | null; active: boolean }) {
  const [editing, setEditing] = useState(false);
  const { pending, errors, run } = useAction();

  if (!editing) {
    return (
      <div className="flex flex-wrap gap-gutter-sm">
        <Button variant="secondary" small icon="edit" onClick={() => setEditing(true)}>
          Editar nombre
        </Button>
        <Button
          variant="ghost"
          small
          icon={active ? 'archive' : 'unarchive'}
          disabled={pending}
          onClick={() => {
            if (!active || window.confirm('¿Archivar este protocolo? Deja de ofrecerse para nuevas pautas; las pautas ya creadas no cambian.')) {
              void run(() => setProtocolActive(id, !active));
            }
          }}
        >
          {active ? 'Archivar' : 'Reactivar'}
        </Button>
        <FormError msg={errors._form} />
      </div>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        void run(() => updateProtocol(id, fd), () => setEditing(false));
      }}
      className="flex max-w-xl flex-col gap-gutter-md"
    >
      <Input label="Nombre" name="name" required minLength={3} maxLength={80} defaultValue={name} error={errors.name} />
      <Textarea label="Descripción (opcional)" name="description" rows={2} maxLength={500} defaultValue={description ?? ''} error={errors.description} />
      <FormError msg={errors._form} />
      <div className="flex gap-gutter-sm">
        <Button type="submit" disabled={pending}>
          {pending ? 'Guardando…' : 'Guardar'}
        </Button>
        <Button variant="ghost" onClick={() => setEditing(false)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

/** Encabezado de una fase: renombrar, cambiar semanas, mover o borrar. */
export function PhaseHeader({
  protocolId,
  phase,
  order,
  index,
  canEdit,
}: {
  protocolId: string;
  phase: { id: string; name: string; weeks: number };
  order: string[];
  index: number;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const { pending, errors, run } = useAction();

  function move(delta: -1 | 1) {
    const ids = [...order];
    const t = index + delta;
    if (t < 0 || t >= ids.length) return;
    [ids[index], ids[t]] = [ids[t]!, ids[index]!];
    void run(() => reorderPhases(protocolId, ids));
  }

  if (editing) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          void run(() => updatePhase(phase.id, fd), () => setEditing(false));
        }}
        className="flex flex-wrap items-end gap-gutter-sm"
      >
        <div className="w-64">
          <Input label="Nombre de la fase" name="name" required maxLength={60} defaultValue={phase.name} error={errors.name} />
        </div>
        <div className="w-28">
          <Input label="Semanas" name="weeks" type="number" min={1} max={52} required defaultValue={phase.weeks} className="font-mono" error={errors.weeks} />
        </div>
        <Button type="submit" disabled={pending}>
          Guardar
        </Button>
        <Button variant="ghost" onClick={() => setEditing(false)}>
          Cancelar
        </Button>
        <FormError msg={errors._form} />
      </form>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
      <h2 className="flex items-baseline gap-gutter-sm text-title-lg text-on-surface">
        <span className="font-display text-[34px] leading-none">{index + 1}</span>
        {phase.name}
        <span className="text-label-md font-normal text-on-surface-variant">
          {phase.weeks} {phase.weeks === 1 ? 'semana' : 'semanas'}
        </span>
      </h2>
      {canEdit && (
        <div className="flex items-center gap-0.5">
          <IconBtn label="Subir fase" icon="arrow_upward" disabled={pending || index === 0} onClick={() => move(-1)} />
          <IconBtn label="Bajar fase" icon="arrow_downward" disabled={pending || index === order.length - 1} onClick={() => move(1)} />
          <IconBtn label="Editar fase" icon="edit" disabled={pending} onClick={() => setEditing(true)} />
          <IconBtn
            label="Borrar fase"
            icon="delete"
            disabled={pending}
            onClick={() => {
              if (window.confirm(`¿Borrar "${phase.name}" y sus ejercicios? Las pautas ya creadas desde ella no cambian.`)) void run(() => deletePhase(phase.id));
            }}
          />
        </div>
      )}
      <FormError msg={errors._form} />
    </div>
  );
}

export function AddPhaseForm({ protocolId, nextNumber }: { protocolId: string; nextNumber: number }) {
  const [open, setOpen] = useState(false);
  const { pending, errors, run } = useAction();
  if (!open) {
    return (
      <Button variant="secondary" icon="add" onClick={() => setOpen(true)} className="self-start">
        Añadir fase
      </Button>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        void run(() => addPhase(protocolId, fd), () => setOpen(false));
      }}
      className="flex flex-wrap items-end gap-gutter-sm"
    >
      <div className="w-64">
        <Input label="Nombre de la fase" name="name" required maxLength={60} defaultValue={`Fase ${nextNumber}`} error={errors.name} />
      </div>
      <div className="w-28">
        <Input label="Semanas" name="weeks" type="number" min={1} max={52} required defaultValue={4} className="font-mono" error={errors.weeks} />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? 'Guardando…' : 'Añadir'}
      </Button>
      <Button variant="ghost" onClick={() => setOpen(false)}>
        Cancelar
      </Button>
      <FormError msg={errors._form} />
    </form>
  );
}

function IconBtn({ label, icon, disabled, onClick }: { label: string; icon: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-10 w-10 items-center justify-center rounded-btn-sm text-on-surface-variant transition-colors duration-[120ms] hover:bg-surface-container hover:text-on-surface disabled:pointer-events-none disabled:opacity-40"
    >
      <Icon name={icon} size={18} />
    </button>
  );
}

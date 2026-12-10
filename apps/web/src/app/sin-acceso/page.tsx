import { AuthShell } from '@/components/AuthShell';
import { SignOutButton } from '@/components/SignOutButton';
import { Icon } from '@/components/ui';

export default function SinAccesoPage() {
  return (
    <AuthShell region="Otro">
      <Icon name="lock" size={36} className="text-on-surface-variant" />
      <h1 className="font-headline text-display-md text-on-surface">Sin acceso</h1>
      <p className="text-body-lg text-on-surface-variant">
        Tu cuenta no está habilitada en el equipo. Pide a un administrador que te dé acceso.
      </p>
      <div>
        <SignOutButton />
      </div>
    </AuthShell>
  );
}

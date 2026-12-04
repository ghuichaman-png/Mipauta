import { SignOutButton } from '@/components/SignOutButton';
import { Card, Icon } from '@/components/ui';

export default function SinAccesoPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-gutter-lg">
      <Card className="flex w-full max-w-md flex-col gap-gutter-md p-gutter-xl">
        <Icon name="lock" size={32} className="text-on-surface-variant" />
        <h1 className="font-headline text-headline-md text-on-surface">Sin acceso</h1>
        <p className="text-body-md text-on-surface-variant">
          Tu cuenta no está habilitada en el equipo. Pide a un administrador que te dé acceso.
        </p>
        <div>
          <SignOutButton />
        </div>
      </Card>
    </main>
  );
}

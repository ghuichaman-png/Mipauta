import { SignOutButton } from '@/components/SignOutButton';

export default function SinAccesoPage() {
  return (
    <main style={{ maxWidth: 480, margin: '80px auto', padding: 16 }}>
      <h1>Sin acceso</h1>
      <p>Tu cuenta no está habilitada en el equipo. Pide a un administrador que te dé acceso.</p>
      <SignOutButton />
    </main>
  );
}

import { useRouter } from 'expo-router';
import { CreatePin } from '../src/components/CreatePin';

/** Desde Mi pauta, con la app ya abierta. */
export default function ActivarPin() {
  const router = useRouter();
  return <CreatePin onCancel={() => router.back()} onCreated={() => router.back()} />;
}

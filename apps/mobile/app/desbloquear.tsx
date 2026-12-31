import { EnterPin } from '../src/components/EnterPin';
import { useAppState } from '../src/lib/appState';

export default function Desbloquear() {
  const { onUnlocked } = useAppState();
  return <EnterPin message="Ingresa tu PIN para ver tu pauta" submitLabel="Entrar" onOk={onUnlocked} />;
}

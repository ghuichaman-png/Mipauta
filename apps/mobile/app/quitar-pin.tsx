import { useRouter } from 'expo-router';
import { EnterPin } from '../src/components/EnterPin';
import { Button } from '../src/components/ui';
import { disablePin } from '../src/lib/pin';

/** Desde Mi pauta: pide el PIN actual y, si es correcto, deja la app sin PIN. */
export default function QuitarPin() {
  const router = useRouter();
  return (
    <EnterPin
      message="Ingresa tu PIN actual para quitarlo"
      submitLabel="Quitar PIN"
      onOk={async () => {
        await disablePin();
        router.back();
      }}
    >
      <Button label="Cancelar" kind="ghost" onPress={() => router.back()} />
    </EnterPin>
  );
}

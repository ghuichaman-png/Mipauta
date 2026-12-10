'use client';

import QRCode from 'qrcode';
import { useState } from 'react';
import { Button, Card } from '@/components/ui';
import { formatShortDate } from '@/lib/dates';
import { createDeviceLink } from './actions';

/** El token solo vive en esta función: se convierte en imagen QR y se descarta (no se guarda en estado, URL ni logs). */
export function LinkDevice({ patientId }: { patientId: string }) {
  const [qr, setQr] = useState<{ dataUrl: string; expiresAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function generate() {
    setPending(true);
    setError(null);
    const r = await createDeviceLink(patientId);
    if (!r.ok) {
      setError(r.error);
      setPending(false);
      return;
    }
    try {
      const dataUrl = await QRCode.toDataURL(r.qrPayload, { width: 256, margin: 1, errorCorrectionLevel: 'M' });
      setQr({ dataUrl, expiresAt: r.expiresAt });
    } catch {
      setError('No se pudo dibujar el código QR. Genera uno nuevo.');
    }
    setPending(false);
  }

  return (
    <div className="flex flex-col gap-gutter-sm">
      <Button variant="secondary" icon="qr_code_2" disabled={pending} onClick={generate}>
        {pending ? 'Generando…' : 'Vincular celular'}
      </Button>
      {error && (
        <p role="alert" className="text-label-sm text-error-ink">
          {error}
        </p>
      )}
      {qr && (
        <Card className="flex max-w-xs flex-col items-center gap-gutter-md">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr.dataUrl} alt="Código QR de vinculación" width={256} height={256} />
          <p className="text-center text-body-md text-on-surface">
            Válido por 7 días, un solo uso.
            <br />
            <span className="text-label-md text-on-surface-variant">
              Vence el <span className="font-mono">{formatShortDate(qr.expiresAt.slice(0, 10), true)}</span>. Se muestra una sola vez; los códigos anteriores quedaron
              revocados.
            </span>
          </p>
          <Button variant="secondary" onClick={() => setQr(null)}>
            Cerrar
          </Button>
        </Card>
      )}
    </div>
  );
}

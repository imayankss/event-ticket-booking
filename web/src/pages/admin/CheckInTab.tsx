import { FormEvent, useEffect, useRef, useState } from 'react';
import { api, formatDate } from '../../api';

interface CheckIn {
  ticketCode: string;
  tickets: number;
  checkedInAt: string;
  attendee: { name: string; email: string };
  event: { name: string };
}

type Result = { ok: true; data: CheckIn } | { ok: false; error: string } | null;

// BarcodeDetector is built into Chrome/Edge/Android; elsewhere staff type the code.
declare const BarcodeDetector: { new (opts: { formats: string[] }): { detect(src: HTMLVideoElement): Promise<{ rawValue: string }[]> } };
const canScan = typeof window !== 'undefined' && 'BarcodeDetector' in window;

/** Door check-in: scan a QR with the camera or type the code. With `eventId`, other events' tickets are refused. */
export function CheckInTab({ eventId, onCheckedIn }: { eventId?: number; onCheckedIn?: () => void }) {
  const [code, setCode] = useState('');
  const [result, setResult] = useState<Result>(null);
  const [scanning, setScanning] = useState(false);
  const video = useRef<HTMLVideoElement>(null);

  const checkIn = async (ticketCode: string) => {
    try {
      setResult({ ok: true, data: await api<CheckIn>('/admin/check-in', 'POST', { ticketCode, eventId }) });
      onCheckedIn?.();
    } catch (err) {
      setResult({ ok: false, error: (err as Error).message });
    }
    setCode('');
  };

  useEffect(() => {
    if (!scanning) return;
    let stream: MediaStream | undefined;
    let stopped = false;
    const detector = new BarcodeDetector({ formats: ['qr_code'] });

    (async () => {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      video.current!.srcObject = stream;
      await video.current!.play();
      while (!stopped) {
        const [found] = await detector.detect(video.current!).catch(() => []);
        if (found) {
          setScanning(false);
          return checkIn(found.rawValue);
        }
        await new Promise((r) => setTimeout(r, 250));
      }
    })().catch(() => setResult({ ok: false, error: 'Camera not available. Type the code instead.' }));

    return () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [scanning]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.trim()) checkIn(code);
  };

  return (
    <div className="mx-auto max-w-md space-y-4">
      <form onSubmit={submit} className="card space-y-3">
        <label className="block">
          <span className="label">Ticket code</span>
          <input className="input font-mono uppercase" placeholder="ABCD-1234" value={code}
            onChange={(e) => setCode(e.target.value)} autoFocus />
        </label>
        <div className="flex gap-2">
          <button className="btn-primary flex-1">Check in</button>
          {canScan && (
            <button type="button" className="btn-ghost flex-1" onClick={() => setScanning(!scanning)}>
              {scanning ? 'Stop camera' : '📷 Scan QR'}
            </button>
          )}
        </div>
        {scanning && <video ref={video} className="aspect-square w-full rounded-xl bg-black object-cover" muted playsInline />}
      </form>

      {result?.ok && (
        <div className="card border-ok/40 bg-ok/5">
          <p className="text-lg font-bold text-ok">✅ Admit {result.data.tickets}</p>
          <p className="font-semibold">{result.data.attendee.name} <span className="text-muted">({result.data.attendee.email})</span></p>
          <p className="text-sm text-muted">{result.data.event.name} · {result.data.ticketCode} · {formatDate(result.data.checkedInAt)}</p>
        </div>
      )}
      {result && !result.ok && (
        <div className="card border-danger/40 bg-danger/5">
          <p className="text-lg font-bold text-danger">⛔ Do not admit</p>
          <p className="text-sm">{result.error}</p>
        </div>
      )}
    </div>
  );
}

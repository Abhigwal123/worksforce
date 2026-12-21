import { useEffect, useRef, useState, type ReactNode } from 'react';
import { today } from '@/ui';

export const rupees = (paise: number | null | undefined) =>
  paise === null || paise === undefined ? '—' : (paise / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });

/** 'SOME_CODE' → 'Some code'. */
export const words = (code: string | null | undefined) =>
  code ? code.charAt(0) + code.slice(1).toLowerCase().replace(/_/g, ' ') : '—';

export const hhmm = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—');

export const duration = (min: number | null | undefined) => (min === null || min === undefined ? '—' : `${Math.floor(min / 60)}h ${min % 60}m`);

/** First and last day of a 'YYYY-MM'. */
export function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number);
  return { from: `${month}-01`, to: `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}` };
}

export function MonthPicker({ month, onChange, max = today().slice(0, 7) }: { month: string; onChange: (m: string) => void; max?: string }) {
  return <input type="month" aria-label="Month" value={month} max={max || undefined} onChange={(e) => e.target.value && onChange(e.target.value)} />;
}

export function Card({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="card">
      <span className="muted">{label}</span>
      <b>{value}</b>
    </div>
  );
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="overlay">
      <div className="dialog">
        <div className="page-head">
          <h2>{title}</h2>
          <button onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** A JPEG no wider or taller than 1280 px. */
function toJpeg(source: CanvasImageSource, width: number, height: number) {
  const scale = Math.min(1, 1280 / Math.max(width, height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(width * scale), height: Math.round(height * scale) });
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read the picture'))), 'image/jpeg', 0.9));
}

/** Live webcam preview; `capture` grabs one frame. */
export function useCamera() {
  const ref = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let stream: MediaStream | undefined;
    let gone = false;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } } });
        if (gone) return stop();
        if (ref.current) ref.current.srcObject = stream;
      } catch {
        setError('The camera could not be opened. Allow camera access in the browser.');
      }
    })();
    return () => {
      gone = true;
      stop();
    };
  }, []);

  const view = error ? <p className="error">{error}</p> : <video ref={ref} autoPlay playsInline muted onPlaying={() => setReady(true)} />;
  const capture = () => {
    const v = ref.current!;
    return toJpeg(v, v.videoWidth, v.videoHeight);
  };
  return { view, ready: ready && !error, capture };
}

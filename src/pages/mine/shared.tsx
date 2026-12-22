import { useEffect, useRef, useState, type ReactNode } from 'react';
import { today } from '@/ui';
import { Chip, toneOf } from '@/ui/brand';

export const rupees = (paise: number | null | undefined) =>
  paise === null || paise === undefined ? '—' : (paise / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });

/** 'SOME_CODE' → 'Some code'. */
export const words = (code: string | null | undefined) =>
  code ? code.charAt(0) + code.slice(1).toLowerCase().replace(/_/g, ' ') : '—';

export const hhmm = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—');

/** A coloured pill for a status code such as PRESENT or HALF_DAY. */
export const StatusChip = ({ code }: { code: string | null | undefined }) => <Chip tone={toneOf(code)}>{words(code)}</Chip>;

export const duration = (min: number | null | undefined) => (min === null || min === undefined ? '—' : `${Math.floor(min / 60)}h ${min % 60}m`);

/** First and last day of a 'YYYY-MM'. */
export function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number);
  return { from: `${month}-01`, to: `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}` };
}

export function MonthPicker({ month, onChange, max = today().slice(0, 7) }: { month: string; onChange: (m: string) => void; max?: string }) {
  return <input type="month" aria-label="Month" value={month} max={max || undefined} onChange={(e) => e.target.value && onChange(e.target.value)} />;
}

/** Colour stripe by what the card counts, so a row of cards reads at a glance. */
const cardTone = (label: string) => {
  const l = label.toLowerCase();
  if (/^(present|approved)/.test(l)) return 'good';
  if (/half|pending|not marked|late/.test(l)) return 'warn';
  if (/absent|fine|reject/.test(l)) return 'bad';
  if (/leave/.test(l)) return 'info';
  if (/week off|holiday/.test(l)) return 'violet';
  return '';
};

export function Card({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className={`card ${cardTone(label)}`}>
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

/** Convert an image File (from native phone camera fallback) to a resized JPEG Blob. */
export async function fileToJpeg(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error('Could not read the selected photo.'));
    });
    return await toJpeg(img, img.naturalWidth, img.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface PhotoQuality {
  brightness: number;
  sharpness: number;
  ok: boolean;
  tone: 'good' | 'warn';
  message: string;
}

/** Measure mean luminance (0-255) and Laplacian variance (sharpness) over the center crop. */
function measureQuality(source: CanvasImageSource, width: number, height: number): PhotoQuality {
  const size = 120;
  const cw = Math.max(1, Math.round(width * 0.55));
  const ch = Math.max(1, Math.round(height * 0.65));
  const sx = Math.round((width - cw) / 2);
  const sy = Math.round((height - ch) / 2);
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, sx, sy, cw, ch, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;
  const gray = new Float32Array(size * size);
  let sum = 0;
  for (let i = 0; i < size * size; i++) {
    const lum = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    gray[i] = lum;
    sum += lum;
  }
  const brightness = Math.round(sum / (size * size));
  let lapSum = 0;
  let lapSq = 0;
  let n = 0;
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const idx = y * size + x;
      const lap = -gray[idx - size] - gray[idx - 1] + 4 * gray[idx] - gray[idx + 1] - gray[idx + size];
      lapSum += lap;
      lapSq += lap * lap;
      n++;
    }
  }
  const mean = lapSum / n;
  const sharpness = Math.round(lapSq / n - mean * mean);
  if (brightness < 60) {
    return { brightness, sharpness, ok: false, tone: 'warn', message: 'Too dark — face a light' };
  }
  if (brightness > 225) {
    return { brightness, sharpness, ok: false, tone: 'warn', message: 'Too bright — avoid glare behind you' };
  }
  if (sharpness < 38) {
    return { brightness, sharpness, ok: false, tone: 'warn', message: 'Hold steady — image looks blurry' };
  }
  return { brightness, sharpness, ok: true, tone: 'good', message: 'Good light & sharp' };
}

/** Check brightness and sharpness of a captured JPEG Blob. */
export async function checkPhotoQuality(blob: Blob): Promise<PhotoQuality> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error('Could not inspect photo quality.'));
    });
    return measureQuality(img, img.naturalWidth, img.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface CameraGuide {
  label?: string;
  showOval?: boolean;
}

/** Live webcam preview with biometric oval framing, shutter flash, and live light/sharpness check. */
export function useCamera(guide?: CameraGuide) {
  const ref = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [quality, setQuality] = useState<PhotoQuality | null>(null);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    let stream: MediaStream | undefined;
    let gone = false;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Live camera preview is unavailable here. Use the camera button below to take a selfie.');
      return;
    }
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } } });
        if (gone) return stop();
        if (ref.current) ref.current.srcObject = stream;
      } catch (err) {
        const name = (err as DOMException)?.name;
        if (name === 'NotAllowedError') {
          setError('Camera permission is blocked in your browser. Allow camera access in site settings (lock icon in address bar), or use the camera button below.');
        } else {
          setError('Live camera preview could not be opened. Use the camera button below to take a selfie.');
        }
      }
    })();
    return () => {
      gone = true;
      stop();
    };
  }, []);

  useEffect(() => {
    if (!ready || error) return;
    const id = window.setInterval(() => {
      const v = ref.current;
      if (v && v.videoWidth > 0 && v.videoHeight > 0) {
        try {
          setQuality(measureQuality(v, v.videoWidth, v.videoHeight));
        } catch {
          // ignore transient frame read issues
        }
      }
    }, 550);
    return () => window.clearInterval(id);
  }, [ready, error]);

  const showOval = guide?.showOval !== false;
  const view = error ? (
    <p className="error">{error}</p>
  ) : (
    <div className={`cam-frame ${flash ? 'flash' : ''}`}>
      <video ref={ref} autoPlay playsInline muted onPlaying={() => setReady(true)} />
      {showOval && (
        <div className="cam-oval-wrap">
          <div className={`cam-oval ${quality ? quality.tone : ''}`} />
        </div>
      )}
      {guide?.label && <span className="cam-pill top-pill">{guide.label}</span>}
      {ready && quality && (
        <span className={`cam-pill bottom-pill ${quality.tone}`}>{quality.message}</span>
      )}
    </div>
  );

  const capture = () => {
    const v = ref.current!;
    setFlash(true);
    window.setTimeout(() => setFlash(false), 300);
    return toJpeg(v, v.videoWidth, v.videoHeight);
  };
  return { view, ready: ready && !error, capture, quality };
}

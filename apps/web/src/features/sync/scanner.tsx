import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X, Zap } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import { CODE_LENGTH, readCode } from './code';

export const canScan = () => Boolean(navigator.mediaDevices?.getUserMedia);

/** Frames are shrunk to this before reading: enough for a QR code, and quick on a phone. */
const READ_SIZE = 640;
const READ_EVERY = 120;
/** How long the found code stays framed. */
const HOLD = 900;
const FRAME = 230;

interface Point {
  x: number;
  y: number;
}
type Corners = [topLeft: Point, topRight: Point, bottomRight: Point, bottomLeft: Point];

/** Where the frame goes to sit around a code: its middle, size and tilt on screen, with a little room. */
export function frameAround([tl, tr, br, bl]: Corners): { x: number; y: number; size: number; tilt: number } {
  const side = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
  return {
    x: (tl.x + tr.x + br.x + bl.x) / 4,
    y: (tl.y + tr.y + br.y + bl.y) / 4,
    size: ((side(tl, tr) + side(tr, br) + side(br, bl) + side(bl, tl)) / 4) * 1.22,
    tilt: (Math.atan2(tr.y - tl.y, tr.x - tl.x) * 180) / Math.PI,
  };
}

const problem = (e: unknown) => {
  const name = (e as Error)?.name;
  if (name === 'NotAllowedError') return 'Camera access is off for this site.\nAllow it in your browser, or type the code.';
  if (name === 'NotFoundError') return 'No camera found.\nType the code instead.';
  return 'Could not open the camera.\nType the code instead.';
};

/** Full-screen camera that finds a sync QR code, frames it, then hands the code over. Nothing it sees is saved or sent. */
export function Scanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const [error, setError] = useState('');
  const [found, setFound] = useState<ReturnType<typeof frameAround> | null>(null);
  /** Null when the camera has no light. */
  const [torch, setTorch] = useState<boolean | null>(null);
  const done = useRef(onCode);
  useEffect(() => void (done.current = onCode));

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stream: MediaStream | undefined;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    void (async () => {
      try {
        const [{ default: jsQR }, camera] = await Promise.all([
          import('jsqr'),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }).then((s) => {
            stream = s;
            // Closed while the browser was still asking.
            if (stopped) s.getTracks().forEach((t) => t.stop());
            return s;
          }),
        ]);
        const el = video.current;
        if (stopped || !el || !ctx) return;
        track.current = camera.getVideoTracks()[0] ?? null;
        const abilities = track.current?.getCapabilities?.() as { torch?: boolean } | undefined;
        if (abilities?.torch) setTorch(false);
        el.srcObject = camera;
        await el.play();

        const look = () => {
          if (stopped) return;
          const { videoWidth: w, videoHeight: h } = el;
          if (w && h) {
            const shrink = Math.min(1, READ_SIZE / Math.max(w, h));
            canvas.width = Math.round(w * shrink);
            canvas.height = Math.round(h * shrink);
            ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
            const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const hit = jsQR(data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' });
            // Other QR codes are ignored.
            const code = hit?.data.includes('#sync=') ? readCode(hit.data) : '';
            if (hit && code.length === CODE_LENGTH) {
              // The picture fills the screen, cropped, so its points have to be moved to where they show.
              const box = el.getBoundingClientRect();
              const scale = Math.max(box.width / canvas.width, box.height / canvas.height);
              const at = (p: Point) => ({ x: p.x * scale + (box.width - canvas.width * scale) / 2, y: p.y * scale + (box.height - canvas.height * scale) / 2 });
              const { topLeftCorner, topRightCorner, bottomRightCorner, bottomLeftCorner } = hit.location;
              el.pause();
              navigator.vibrate?.(40);
              setFound(frameAround([at(topLeftCorner), at(topRightCorner), at(bottomRightCorner), at(bottomLeftCorner)]));
              timer = setTimeout(() => done.current(code), HOLD);
              return;
            }
          }
          timer = setTimeout(look, READ_EVERY);
        };
        look();
      } catch (e) {
        if (!stopped) setError(problem(e));
      }
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const frame: CSSProperties = found
    ? { left: found.x, top: found.y, width: found.size, height: found.size, transform: `translate(-50%, -50%) rotate(${found.tilt}deg)` }
    : { left: '50%', top: '45%', width: FRAME, height: FRAME, transform: 'translate(-50%, -50%)' };
  const corner = cn('absolute transition-all duration-300', found ? 'size-7 border-[#ff8a14]' : 'size-9 border-white');
  const round = 'grid size-11 place-items-center rounded-full bg-black/45 text-white hover:bg-black/65';

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content aria-describedby={undefined} className="fixed inset-0 z-[80] overflow-hidden bg-black text-white">
          <DialogPrimitive.Title className="sr-only">Scan QR code</DialogPrimitive.Title>
          <video ref={video} muted playsInline className="absolute inset-0 size-full object-cover" />
          {!error && (
            // One element is both the frame and the dimming around it, so they move together.
            <div
              aria-hidden
              style={frame}
              className={cn(
                'absolute rounded-3xl shadow-[0_0_0_200vmax_rgb(0_0_0/.6)] transition-all duration-500 ease-[cubic-bezier(.2,1.25,.4,1)] motion-reduce:transition-none',
              )}
            >
              <i className={cn(corner, 'left-0 top-0 rounded-tl-[20px] border-l-4 border-t-4')} />
              <i className={cn(corner, 'right-0 top-0 rounded-tr-[20px] border-r-4 border-t-4')} />
              <i className={cn(corner, 'bottom-0 left-0 rounded-bl-[20px] border-b-4 border-l-4')} />
              <i className={cn(corner, 'bottom-0 right-0 rounded-br-[20px] border-b-4 border-r-4')} />
            </div>
          )}
          <div className="absolute inset-x-4 top-[max(1rem,env(safe-area-inset-top))] flex justify-between">
            <button type="button" aria-label="Close" onClick={onClose} className={round}>
              <X className="size-5" aria-hidden />
            </button>
            {torch !== null && (
              <button
                type="button"
                aria-label="Torch"
                aria-pressed={torch}
                onClick={() => {
                  void track.current?.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).then(() => setTorch(!torch));
                }}
                className={cn(round, torch && 'bg-white text-black hover:bg-white')}
              >
                <Zap className="size-5" aria-hidden />
              </button>
            )}
          </div>
          <div className="absolute inset-x-4 bottom-[max(2rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-4 text-center">
            <p role="status" className="m-0 whitespace-pre-line font-semibold">
              {error || (found ? 'Got it' : 'Point at the QR code')}
            </p>
            {!found && (
              <button type="button" onClick={onClose} className="min-h-11 rounded-full bg-white/15 px-5 text-sm font-medium backdrop-blur-md hover:bg-white/25">
                Type the code
              </button>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

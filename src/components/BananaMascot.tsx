import React, { useEffect, useRef, useState } from 'react';
import { Clock, CheckCircle2, RotateCcw, X } from 'lucide-react';
import { BANANA_NOTES_KEY } from '../utils/storage';

const TOTAL_SECONDS = 30 * 60;

export function drawBananaMascot(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, 96, 96);
  ctx.fillStyle = '#17201c';
  ctx.fillRect(0, 0, 96, 96);

  ctx.save();
  ctx.translate(48, 52);
  ctx.rotate(-0.3);

  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 38, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e8c33a';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#8a6d1f';
  ctx.stroke();

  ctx.fillStyle = '#6b5a1c';
  ctx.fillRect(-4, -46, 8, 10);

  ctx.fillStyle = 'rgba(107, 90, 28, 0.55)';
  const spots: Array<[number, number, number]> = [
    [-10, 22, 3],
    [12, 12, 2.5],
    [8, -20, 2],
    [-12, -8, 2],
  ];
  spots.forEach(([a, b, r]) => {
    ctx.beginPath();
    ctx.arc(a, b, r, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#ffffff';
  [-9, 9].forEach((a) => {
    ctx.beginPath();
    ctx.arc(a, -8, 6, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#0f1412';
  [-9, 9].forEach((a) => {
    ctx.beginPath();
    ctx.arc(a + 1, -7, 2.5, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.beginPath();
  ctx.arc(0, 6, 10, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#0f1412';
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 18, 5, 6, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e57a8a';
  ctx.fill();

  ctx.restore();
}

interface BananaMascotProps {
  profileId?: string;
  initialNotes?: string;
  onSaveNotes?: (notes: string) => void;
}

export const BananaMascot: React.FC<BananaMascotProps> = ({
  profileId,
  initialNotes,
  onSaveNotes,
}) => {
  const avatarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const reminderCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const [bubbleOpen, setBubbleOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [notes, setNotes] = useState(() => {
    if (typeof initialNotes === 'string') return initialNotes;
    try {
      return localStorage.getItem(BANANA_NOTES_KEY) || '';
    } catch {
      return '';
    }
  });
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);
  const [position, setPosition] = useState<{ right: number; bottom: number } | null>(null);

  useEffect(() => {
    if (typeof initialNotes === 'string') {
      setNotes(initialNotes);
    }
  }, [profileId, initialNotes]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const dragState = useRef({
    down: false,
    moved: false,
    startX: 0,
    startY: 0,
    startRight: 24,
    startBottom: 24,
  });

  useEffect(() => {
    drawBananaMascot(avatarCanvasRef.current);
  }, []);

  useEffect(() => {
    if (reminderOpen) {
      drawBananaMascot(reminderCanvasRef.current);
    }
  }, [reminderOpen]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setReminderOpen(true);
          return TOTAL_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleNotesChange = (val: string) => {
    const clamped = val.slice(0, 2000);
    setNotes(clamped);
    if (onSaveNotes) {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        onSaveNotes(clamped);
      }, 650);
    } else {
      try {
        localStorage.setItem(BANANA_NOTES_KEY, clamped);
      } catch {
        // Ignore storage error
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const box = containerRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    dragState.current = {
      down: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      startRight: window.innerWidth - rect.right,
      startBottom: window.innerHeight - rect.bottom,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragState.current;
    if (!d.down) return;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 6) return;
    d.moved = true;
    const box = containerRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const nextRight = Math.min(
      Math.max(8, d.startRight - (e.clientX - d.startX)),
      window.innerWidth - rect.width - 8
    );
    const nextBottom = Math.min(
      Math.max(8, d.startBottom - (e.clientY - d.startY)),
      window.innerHeight - rect.height - 8
    );
    setPosition({ right: nextRight, bottom: nextBottom });
  };

  const handlePointerUp = () => {
    const d = dragState.current;
    if (d.down && !d.moved) {
      setBubbleOpen((prev) => !prev);
    }
    d.down = false;
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const progressPct = ((TOTAL_SECONDS - secondsLeft) / TOTAL_SECONDS) * 100;

  return (
    <>
      <div
        ref={containerRef}
        style={
          position
            ? { right: `${position.right}px`, bottom: `${position.bottom}px`, touchAction: 'none' }
            : { touchAction: 'none' }
        }
        className={`fixed z-40 select-none flex flex-col items-end ${
          position ? '' : 'bottom-16 md:bottom-4 right-3 md:right-4'
        }`}
      >
        {bubbleOpen && (
          <div
            role="region"
            aria-label="Bloc de notas de Banana Rancia"
            className="mb-3 w-[calc(100vw-2rem)] max-w-80 bg-[#17201c]/95 backdrop-blur-md border border-[#bfdd31]/35 rounded-2xl p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#bfdd31]">Banana Rancia · Notas</span>
              <button
                type="button"
                aria-label="Cerrar bloc de notas"
                onClick={() => setBubbleOpen(false)}
                className="text-[#98aba2] hover:text-white p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#98aba2]">
              Anota pendientes financieros; te los recordaré cada 30 minutos:
            </p>

            <textarea
              aria-label="Notas rápidas de Banana Rancia"
              value={notes}
              onChange={(e) => handleNotesChange(e.target.value)}
              placeholder="Ej. Revisar factura de luz, pagar tarjeta..."
              className="w-full h-24 bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg p-2.5 text-xs text-white placeholder-[#98aba2]/40 focus:outline-none resize-none font-mono"
            />

            <div className="pt-2 border-t border-[#2e453a]/40 flex items-center justify-between gap-2">
              <div className="flex-1 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span className="text-[#98aba2]">Siguiente aviso</span>
                  <span className="text-[#bfdd31] font-bold">
                    {mm}:{ss}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#0f1412] rounded-full overflow-hidden">
                  <div className="h-full bg-[#bfdd31]" style={{ width: `${progressPct}%` }} />
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSecondsLeft(TOTAL_SECONDS);
                  setReminderOpen(true);
                }}
                aria-label="Probar recordatorio de Banana Rancia"
                className="px-2.5 py-1.5 bg-[#2e453a] hover:bg-[#bfdd31] hover:text-[#0f1412] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Probar
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          aria-label="Abrir bloc de notas de Banana Rancia"
          aria-expanded={bubbleOpen}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="relative w-12 h-12 md:w-14 md:h-14 rounded-full border-2 border-[#bfdd31]/60 bg-[#17201c] shadow-xl cursor-grab active:cursor-grabbing overflow-visible flex items-center justify-center focus-visible:outline-2 focus-visible:outline-[#bfdd31]"
        >
          <canvas
            ref={avatarCanvasRef}
            width={96}
            height={96}
            className="w-full h-full rounded-full pointer-events-none"
          />
          {notes.trim().length > 0 && (
            <span
              aria-label="Tienes notas guardadas"
              className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#d9a324] border-2 border-[#0f1412]"
            />
          )}
        </button>
      </div>

      {reminderOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="banana-reminder-title"
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setReminderOpen(false)}
        >
          <div
            className="bg-[#17201c] border border-[#bfdd31]/40 w-full max-w-lg rounded-2xl shadow-2xl p-6 flex flex-col sm:flex-row gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col items-center justify-center shrink-0">
              <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-[#bfdd31]/50 bg-[#0f1412]">
                <canvas ref={reminderCanvasRef} width={96} height={96} className="w-full h-full" />
              </div>
              <span className="text-xs font-bold text-[#bfdd31] mt-2 font-mono">Banana Rancia</span>
            </div>

            <div className="flex-1 flex flex-col justify-between space-y-4">
              <div>
                <p className="text-xs text-[#bfdd31] font-semibold">Recordatorio 30 min</p>
                <h3 id="banana-reminder-title" className="text-lg font-bold text-white mt-0.5">
                  El tiempo vuela — revisa tus notas
                </h3>
              </div>

              <div className="bg-[#0f1412] border border-[#2e453a] rounded-xl p-3.5 font-mono text-xs text-[#e3ece8] max-h-44 overflow-y-auto whitespace-pre-wrap">
                {notes.trim() || '(Aún no escribiste notas en el bloc)'}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSecondsLeft(TOTAL_SECONDS);
                    setReminderOpen(false);
                  }}
                  className="px-3.5 py-2 bg-[#0f1412] hover:bg-[#1d2823] text-[#e3ece8] border border-[#2e453a] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Clock className="w-3.5 h-3.5" />
                  Posponer 30m
                </button>
                <button
                  type="button"
                  onClick={() => setReminderOpen(false)}
                  className="px-4 py-2 bg-[#bfdd31] hover:bg-[#cde847] text-[#0f1412] rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Entendido
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

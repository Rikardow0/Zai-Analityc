import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, CheckCircle2, RotateCcw, X, MousePointer2, Sparkles } from 'lucide-react';
import { BANANA_NOTES_KEY } from '../utils/storage';

const TOTAL_SECONDS = 30 * 60;
const BANANA_STATE_KEY = 'bananaRancia';

interface BananaPersistedState {
  x: number | null;
  y: number | null;
  followMode: boolean;
  lastInteraction: number;
  mensajesVistos: string[];
}

const BANANA_QUOTES = [
  '¿Otra vez gastando en café artesanal? Anótalo antes de que desaparezca tu quincena.',
  'Tus presupuestos me miran con miedo... ¡pon tus números en orden!',
  'Si no vigilas tus deudas, yo vigilo tu moneda dorada.',
  'Ahorra primero, presume después. Consejo de plátano con experiencia.',
  '¿Sabías que con doble clic me pego a tu cursor como cobrador persistente?',
];

function loadBananaState(): BananaPersistedState {
  try {
    const raw = localStorage.getItem(BANANA_STATE_KEY);
    if (!raw) {
      return {
        x: null,
        y: null,
        followMode: false,
        lastInteraction: Date.now(),
        mensajesVistos: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<BananaPersistedState>;
    return {
      x: typeof parsed.x === 'number' && Number.isFinite(parsed.x) ? parsed.x : null,
      y: typeof parsed.y === 'number' && Number.isFinite(parsed.y) ? parsed.y : null,
      followMode: Boolean(parsed.followMode),
      lastInteraction:
        typeof parsed.lastInteraction === 'number' ? parsed.lastInteraction : Date.now(),
      mensajesVistos: Array.isArray(parsed.mensajesVistos)
        ? parsed.mensajesVistos.filter((m): m is string => typeof m === 'string').slice(-20)
        : [],
    };
  } catch {
    return {
      x: null,
      y: null,
      followMode: false,
      lastInteraction: Date.now(),
      mensajesVistos: [],
    };
  }
}

function saveBananaState(state: BananaPersistedState): void {
  try {
    localStorage.setItem(BANANA_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore localStorage quota errors
  }
}

function clampToViewport(x: number, y: number, size: number): { x: number; y: number } {
  if (typeof window === 'undefined') return { x, y };
  const margin = 8;
  const maxX = Math.max(margin, window.innerWidth - size - margin);
  const maxY = Math.max(margin, window.innerHeight - size - margin);
  return {
    x: Math.round(Math.min(Math.max(margin, x), maxX)),
    y: Math.round(Math.min(Math.max(margin, y), maxY)),
  };
}

/**
 * Exact transparent cutout of the user's "Banana Rancia" artwork (./banana-rancia.png)
 * with preserved container/character classes and crisp HiDPI rendering.
 */
export const BananaRanciaSvg: React.FC<{ className?: string }> = ({
  className = 'w-full h-full',
}) => (
  <span className={`circulo-contenedor banana-rancia block relative ${className}`}>
    <img
      src="./banana-rancia.png"
      alt="Banana Rancia"
      draggable={false}
      className="moneda w-full h-full object-contain pointer-events-none select-none block"
    />
  </span>
);

interface BananaMascotProps {
  profileId?: string;
  initialNotes?: string;
  onSaveNotes?: (notes: string) => void;
  isAuthenticated?: boolean;
}

export const BananaMascot: React.FC<BananaMascotProps> = ({
  profileId,
  initialNotes,
  onSaveNotes,
  isAuthenticated = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const jumpTimerRef = useRef<number | null>(null);
  const clickTimerRef = useRef<number | null>(null);
  const persistedRef = useRef<BananaPersistedState>(loadBananaState());

  const [bubbleOpen, setBubbleOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [hasPendingAlert, setHasPendingAlert] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [hoverRotation, setHoverRotation] = useState(4);
  const [isJumping, setIsJumping] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [followMode, setFollowMode] = useState<boolean>(() => persistedRef.current.followMode);
  const [quoteIndex, setQuoteIndex] = useState(0);

  const [notes, setNotes] = useState(() => {
    if (typeof initialNotes === 'string') return initialNotes;
    try {
      return localStorage.getItem(BANANA_NOTES_KEY) || '';
    } catch {
      return '';
    }
  });
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);

  const [coords, setCoords] = useState<{ x: number; y: number } | null>(() => {
    const saved = persistedRef.current;
    if (saved.x !== null && saved.y !== null) {
      return clampToViewport(saved.x, saved.y, 80);
    }
    return null;
  });

  const dragState = useRef({
    down: false,
    moved: false,
    startClientX: 0,
    startClientY: 0,
    startLeft: 0,
    startTop: 0,
  });

  const persistState = useCallback((patch: Partial<BananaPersistedState>) => {
    persistedRef.current = {
      ...persistedRef.current,
      ...patch,
      lastInteraction: Date.now(),
    };
    saveBananaState(persistedRef.current);
  }, []);

  useEffect(() => {
    if (typeof initialNotes === 'string') {
      setNotes(initialNotes);
    }
  }, [profileId, initialNotes]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (jumpTimerRef.current) window.clearTimeout(jumpTimerRef.current);
      if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
    };
  }, []);

  // Keep persisted coordinates safely inside viewport on resize
  useEffect(() => {
    const onResize = () => {
      setCoords((prev) => (prev ? clampToViewport(prev.x, prev.y, 80) : null));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Follow mouse mode (activated via Double Click)
  useEffect(() => {
    if (!followMode) return;
    const onMouseMove = (e: MouseEvent) => {
      const target = clampToViewport(e.clientX + 20, e.clientY + 20, 80);
      setCoords(target);
      persistState({ x: target.x, y: target.y, followMode: true });
    };
    window.addEventListener('mousemove', onMouseMove);
    return () => window.removeEventListener('mousemove', onMouseMove);
  }, [followMode, persistState]);

  // 30-minute financial reminder timer
  useEffect(() => {
    if (!isAuthenticated) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setHasPendingAlert(true);
          setReminderOpen(true);
          return TOTAL_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isAuthenticated]);

  const triggerJump = useCallback(() => {
    setIsJumping(true);
    if (jumpTimerRef.current) window.clearTimeout(jumpTimerRef.current);
    jumpTimerRef.current = window.setTimeout(() => {
      setIsJumping(false);
    }, 400);
  }, []);

  const handleNotesChange = (val: string) => {
    const clamped = val.slice(0, 2000);
    setNotes(clamped);
    if (onSaveNotes) {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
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
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const box = containerRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    dragState.current = {
      down: true,
      moved: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startLeft: rect.left,
      startTop: rect.top,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragState.current;
    if (!d.down) return;
    const dist = Math.hypot(e.clientX - d.startClientX, e.clientY - d.startClientY);
    if (!d.moved && dist < 6) return;
    if (!d.moved) {
      d.moved = true;
      setIsDragging(true);
      if (followMode) {
        setFollowMode(false);
        persistState({ followMode: false });
      }
    }
    const next = clampToViewport(
      d.startLeft + (e.clientX - d.startClientX),
      d.startTop + (e.clientY - d.startClientY),
      80
    );
    setCoords(next);
  };

  const handlePointerUp = () => {
    const d = dragState.current;
    if (d.down && d.moved) {
      setIsDragging(false);
      setCoords((curr) => {
        if (curr) persistState({ x: curr.x, y: curr.y });
        return curr;
      });
    }
    d.down = false;
  };

  const handleClick = () => {
    if (dragState.current.moved) {
      dragState.current.moved = false;
      return;
    }
    if (clickTimerRef.current) {
      window.clearTimeout(clickTimerRef.current);
    }
    clickTimerRef.current = window.setTimeout(() => {
      triggerJump();
      setHasPendingAlert(false);
      setBubbleOpen((prev) => {
        const nextOpen = !prev;
        if (nextOpen) {
          const nextIdx = (quoteIndex + 1) % BANANA_QUOTES.length;
          setQuoteIndex(nextIdx);
          const msg = BANANA_QUOTES[nextIdx];
          const seen = persistedRef.current.mensajesVistos;
          const updatedSeen = seen.includes(msg) ? seen : [...seen.slice(-19), msg];
          persistState({ mensajesVistos: updatedSeen });
        }
        return nextOpen;
      });
    }, 200);
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (clickTimerRef.current) {
      window.clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
    triggerJump();
    setFollowMode((prev) => {
      const next = !prev;
      persistState({ followMode: next });
      return next;
    });
  };

  const handleMouseEnter = () => {
    const randomDeg = (Math.random() > 0.5 ? 1 : -1) * (3 + Math.round(Math.random() * 2));
    setHoverRotation(randomDeg);
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const progressPct = ((TOTAL_SECONDS - secondsLeft) / TOTAL_SECONDS) * 100;

  // Position panel intelligently above/beside mascot so it never overflows the screen
  const isNearLeft = coords !== null && coords.x < 280;
  const isNearTop = coords !== null && coords.y < 260;

  const triggerStateClass = isJumping
    ? 'is-jumping'
    : hasPendingAlert
      ? 'is-shaking'
      : isHovered && !isDragging
        ? 'is-hovered'
        : isDragging
          ? ''
          : 'is-idle';

  return (
    <>
      <div
        ref={containerRef}
        data-testid="banana-rancia-container"
        style={
          coords
            ? {
                left: `${coords.x}px`,
                top: `${coords.y}px`,
                touchAction: 'none',
                transition: followMode ? 'left 180ms ease-out, top 180ms ease-out' : undefined,
              }
            : { touchAction: 'none' }
        }
        className={`fixed z-[9999] select-none bg-transparent ${
          coords
            ? ''
            : isAuthenticated
              ? 'bottom-18 md:bottom-5 right-3.5 md:right-5'
              : 'top-4 right-4 md:top-auto md:bottom-5 md:right-5'
        }`}
      >
        {bubbleOpen && (
          <div
            role="region"
            aria-label="Panel financiero de Banana Rancia"
            className={`absolute ${
              coords === null && !isAuthenticated
                ? 'top-full mt-3 md:top-auto md:bottom-full md:mt-0 md:mb-3'
                : isNearTop
                  ? 'top-full mt-3'
                  : 'bottom-full mb-3'
            } ${
              isNearLeft ? 'left-0' : 'right-0'
            } w-[calc(100vw-2rem)] max-w-80 bg-[#17201c]/95 backdrop-blur-md border border-[#2ECC71]/45 rounded-2xl p-4 shadow-2xl space-y-3`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 shrink-0">
                  <BananaRanciaSvg />
                </div>
                <span className="text-xs font-extrabold text-[#2ECC71] truncate">
                  Banana Rancia · Asistente
                </span>
              </div>
              <button
                type="button"
                aria-label="Cerrar panel de Banana Rancia"
                onClick={() => setBubbleOpen(false)}
                className="text-[#98aba2] hover:text-white p-1 rounded shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#e3ece8]/90 italic bg-[#0f1412] border border-[#2e453a]/80 rounded-lg px-3 py-2 leading-relaxed">
              &ldquo;{BANANA_QUOTES[quoteIndex]}&rdquo;
            </p>

            {isAuthenticated ? (
              <>
                <div className="space-y-1.5">
                  <label
                    htmlFor="banana-notes-textarea"
                    className="block text-[11px] font-semibold text-[#98aba2]"
                  >
                    Pendientes financieros (recordatorio cada 30 min):
                  </label>
                  <textarea
                    id="banana-notes-textarea"
                    aria-label="Notas rápidas de Banana Rancia"
                    value={notes}
                    onChange={(e) => handleNotesChange(e.target.value)}
                    placeholder="Ej. Revisar factura de luz, pagar tarjeta..."
                    className="w-full h-24 bg-[#0f1412] border border-[#2e453a] focus:border-[#2ECC71] rounded-lg p-2.5 text-xs text-white placeholder-[#98aba2]/40 focus:outline-none resize-none font-mono"
                  />
                </div>

                <div className="pt-2 border-t border-[#2e453a]/40 flex items-center justify-between gap-2">
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-[#98aba2]">Siguiente aviso</span>
                      <span className="text-[#2ECC71] font-bold">
                        {mm}:{ss}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-[#0f1412] rounded-full overflow-hidden">
                      <div className="h-full bg-[#2ECC71]" style={{ width: `${progressPct}%` }} />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSecondsLeft(TOTAL_SECONDS);
                      setHasPendingAlert(true);
                      setReminderOpen(true);
                    }}
                    aria-label="Probar recordatorio de Banana Rancia"
                    className="px-2.5 py-1.5 bg-[#2e453a] hover:bg-[#2ECC71] hover:text-[#0f1412] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Probar
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-[#98aba2] leading-relaxed flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-[#F1C40F] shrink-0 mt-0.5" />
                Inicia sesión con tu cuenta de Google para sincronizar tus notas financieras y
                recordatorios por perfil.
              </p>
            )}

            <div className="pt-2 border-t border-[#2e453a]/40 flex items-center justify-between gap-2 text-[11px] text-[#98aba2]">
              <button
                type="button"
                onClick={() => {
                  setFollowMode((prev) => {
                    const next = !prev;
                    persistState({ followMode: next });
                    return next;
                  });
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors ${
                  followMode
                    ? 'bg-[#2ECC71]/15 border-[#2ECC71]/50 text-[#2ECC71] font-bold'
                    : 'bg-[#0f1412] border-[#2e453a] text-[#98aba2] hover:text-white'
                }`}
              >
                <MousePointer2 className="w-3 h-3" />
                {followMode ? 'Siguiendo cursor (ON)' : 'Doble clic: seguir cursor'}
              </button>
              {coords && (
                <button
                  type="button"
                  onClick={() => {
                    setCoords(null);
                    setFollowMode(false);
                    persistState({ x: null, y: null, followMode: false });
                  }}
                  className="text-[11px] text-[#98aba2] hover:text-white underline"
                >
                  Restablecer
                </button>
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          data-testid="banana-rancia-btn"
          aria-label="Abrir panel de Banana Rancia (arrastra para mover, doble clic para seguir cursor)"
          aria-expanded={bubbleOpen}
          title="Banana Rancia · Clic: panel | Arrastrar: mover | Doble clic: seguir cursor"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onClick={handleClick}
          onDoubleClick={handleDoubleClick}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          style={
            {
              '--banana-hover-rot': `${hoverRotation}deg`,
              cursor: isDragging ? 'grabbing' : 'pointer',
            } as React.CSSProperties
          }
          className={`banana-rancia-trigger relative flex items-center justify-center p-0 border-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2ECC71] ${triggerStateClass}`}
        >
          <BananaRanciaSvg className="w-full h-full pointer-events-none" />
          {(notes.trim().length > 0 || hasPendingAlert) && isAuthenticated && (
            <span
              aria-label={hasPendingAlert ? 'Recordatorio pendiente' : 'Tienes notas guardadas'}
              className={`absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full border-2 border-[#0f1412] ${
                hasPendingAlert ? 'bg-[#E74C3C]' : 'bg-[#F1C40F]'
              }`}
            />
          )}
        </button>
      </div>

      {reminderOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="banana-reminder-title"
          className="fixed inset-0 z-[10000] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => {
            setReminderOpen(false);
            setHasPendingAlert(false);
          }}
        >
          <div
            className="bg-[#17201c] border border-[#2ECC71]/45 w-full max-w-lg rounded-2xl shadow-2xl p-6 flex flex-col sm:flex-row gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col items-center justify-center shrink-0">
              <div className="w-24 h-24 rounded-full bg-transparent">
                <BananaRanciaSvg />
              </div>
              <span className="text-xs font-bold text-[#2ECC71] mt-2 font-mono">Banana Rancia</span>
            </div>

            <div className="flex-1 flex flex-col justify-between space-y-4">
              <div>
                <p className="text-xs text-[#2ECC71] font-semibold">Recordatorio 30 min</p>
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
                    setHasPendingAlert(false);
                  }}
                  className="px-3.5 py-2 bg-[#0f1412] hover:bg-[#1d2823] text-[#e3ece8] border border-[#2e453a] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Clock className="w-3.5 h-3.5" />
                  Posponer 30m
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReminderOpen(false);
                    setHasPendingAlert(false);
                  }}
                  className="px-4 py-2 bg-[#2ECC71] hover:bg-[#27AE60] text-[#0f1412] rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5"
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

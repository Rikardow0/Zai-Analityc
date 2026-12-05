import React from 'react';
import { ShieldCheck, Layers, PieChart, AlertCircle, Loader2 } from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';

const GoogleLogo: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.87-3c-1.07.72-2.45 1.15-4.08 1.15-3.14 0-5.8-2.12-6.75-4.97H1.25v3.1A12 12 0 0 0 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.25 14.27A7.2 7.2 0 0 1 4.87 12c0-.79.14-1.56.38-2.27V6.63H1.25A12 12 0 0 0 0 12c0 1.94.46 3.77 1.25 5.37l4-3.1z"
    />
    <path
      fill="#EA4335"
      d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.25 6.63l4 3.1C6.2 6.88 8.86 4.76 12 4.76z"
    />
  </svg>
);

export const AuthScreen: React.FC = () => {
  const { signInWithGoogle, signingIn, authError } = useFirebase();

  return (
    <div className="min-h-[100dvh] bg-[#0f1412] text-[#e3ece8] flex flex-col justify-between relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(191,221,49,0.08),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(217,163,36,0.07),transparent_50%)]"
      />

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-10 sm:px-6 lg:px-8">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Column: Editorial Brand & Architecture */}
          <div className="lg:col-span-7 space-y-6">
            <div className="flex items-center gap-3.5">
              <div className="w-13 h-13 flex items-center justify-center bg-[#17201c] rounded-xl border border-[#2e453a] shadow-lg">
                <span
                  className="text-3xl font-extrabold text-[#d9a324] select-none leading-none"
                  style={{ fontFamily: 'var(--font-kanji)' }}
                >
                  財
                </span>
              </div>
              <div>
                <p className="text-xl font-extrabold tracking-tight text-white">Zai Analytics</p>
                <p className="text-xs text-[#98aba2]">Presupuestos, Finanzas y Economía</p>
              </div>
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl sm:text-4xl lg:text-[2.6rem] font-extrabold tracking-tight text-white leading-[1.12]">
                Tus perfiles financieros, protegidos con tu cuenta de Google.
              </h1>
              <p className="text-sm sm:text-base text-[#98aba2] leading-relaxed max-w-xl">
                Separa presupuestos personales, finanzas de negocio, economía familiar o portafolios
                de inversión en perfiles independientes sincronizados en tiempo real.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#2e453a]/50">
              <div className="space-y-1.5 pt-2">
                <div className="flex items-center gap-2 text-[#bfdd31]">
                  <Layers className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-bold uppercase tracking-wider">Múltiples perfiles</span>
                </div>
                <p className="text-xs text-[#98aba2] leading-relaxed">
                  Crea perfiles para Personal, Negocio, Familia o Inversiones con su propia moneda y
                  meta mensual.
                </p>
              </div>

              <div className="space-y-1.5 pt-2">
                <div className="flex items-center gap-2 text-[#d9a324]">
                  <PieChart className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-bold uppercase tracking-wider">Control integral</span>
                </div>
                <p className="text-xs text-[#98aba2] leading-relaxed">
                  Presupuestos 50/30/20, activos, pasivos, patrimonio, trading, objetivos y
                  simuladores económicos.
                </p>
              </div>

              <div className="space-y-1.5 pt-2">
                <div className="flex items-center gap-2 text-[#e3ece8]">
                  <ShieldCheck className="w-4 h-4 shrink-0 text-[#bfdd31]" />
                  <span className="text-xs font-bold uppercase tracking-wider">Acceso privado</span>
                </div>
                <p className="text-xs text-[#98aba2] leading-relaxed">
                  Acceso exclusivo mediante cuenta de Google verificada. Solo tú puedes leer y
                  modificar tus datos.
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Google-Only Sign-In Card */}
          <div className="lg:col-span-5">
            <section
              aria-label="Acceso con Google"
              className="bg-[#17201c] border border-[#2e453a] rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6"
            >
              <div className="space-y-1.5">
                <p className="text-xs font-mono uppercase tracking-wider text-[#bfdd31]">
                  Acceso exclusivo
                </p>
                <h2 className="text-2xl font-extrabold text-white tracking-tight">
                  Inicia sesión para entrar
                </h2>
                <p className="text-xs sm:text-sm text-[#98aba2] leading-relaxed">
                  Usa tu cuenta de Google para crear o abrir tus perfiles financieros sincronizados
                  en la nube.
                </p>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-red-950/50 border border-red-800/60 text-red-200 text-xs flex items-start gap-2.5 leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="button"
                data-testid="google-signin-btn"
                disabled={signingIn}
                onClick={() => void signInWithGoogle()}
                className="w-full min-h-[48px] px-5 py-3.5 bg-white hover:bg-[#f3f6f4] disabled:opacity-65 text-[#0f1412] rounded-xl font-bold text-sm flex items-center justify-center gap-3 shadow-md transition-colors cursor-pointer disabled:cursor-wait focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bfdd31]"
              >
                {signingIn ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin text-[#0f1412]" />
                    Conectando con Google...
                  </>
                ) : (
                  <>
                    <GoogleLogo />
                    Continuar con Google
                  </>
                )}
              </button>

              <div className="pt-4 border-t border-[#2e453a]/50 space-y-2 text-xs text-[#98aba2]">
                <p className="flex items-center justify-between">
                  <span>Autenticación requerida</span>
                  <span className="font-mono text-[#e3ece8]">Solo Google</span>
                </p>
                <p className="flex items-center justify-between">
                  <span>Aislamiento de perfiles</span>
                  <span className="font-mono text-[#bfdd31]">Por cuenta</span>
                </p>
              </div>
            </section>
          </div>
        </div>
      </main>

      <footer className="relative z-10 px-6 py-4 pb-20 sm:pb-4 text-center text-xs text-[#98aba2]/75 border-t border-[#2e453a]/30">
        Zai Analytics · &ldquo;No recolectamos datos. Forjamos estrategias.&rdquo;
      </footer>
    </div>
  );
};

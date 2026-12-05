import React from 'react';
import { AlertTriangle, LogOut, RotateCcw } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  friendlyMessage: string;
  detailCode: string;
  diagnosticPath: string;
}

function parseErrorForUser(error: Error): {
  friendlyMessage: string;
  detailCode: string;
  diagnosticPath: string;
} {
  const raw = error.message || '';
  try {
    const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
    const inner = (parsed.error || '').toLowerCase();
    const pathLabel = parsed.path ? `Ruta: ${parsed.path}` : '';
    if (inner.includes('permission') || inner.includes('insufficient')) {
      return {
        friendlyMessage:
          'No se pudieron validar los permisos de acceso con tu cuenta de Google. Vuelve a iniciar sesión o recarga la aplicación.',
        detailCode: `Firestore ${parsed.operationType || 'write'}`,
        diagnosticPath: pathLabel,
      };
    }
    if (inner.includes('failed-precondition') || inner.includes('index')) {
      return {
        friendlyMessage:
          'Una consulta en la nube requiere sincronización de índice. Recarga la aplicación para reintentar.',
        detailCode: `Firestore ${parsed.operationType || 'list'}`,
        diagnosticPath: pathLabel,
      };
    }
    if (inner.includes('quota') || inner.includes('resource-exhausted')) {
      return {
        friendlyMessage:
          'Se alcanzó temporalmente el límite de sincronización en la nube. Intenta de nuevo en unos momentos.',
        detailCode: 'Límite de cuota',
        diagnosticPath: pathLabel,
      };
    }
    return {
      friendlyMessage:
        'Ocurrió un error al sincronizar tus datos financieros. Puedes recargar de forma segura sin perder tu cuenta.',
      detailCode: parsed.operationType ? `Sync ${parsed.operationType}` : 'Error de sincronización',
      diagnosticPath: pathLabel,
    };
  } catch {
    return {
      friendlyMessage:
        'Ocurrió un error inesperado en la interfaz. Recarga la aplicación para continuar.',
      detailCode: 'Error de aplicación',
      diagnosticPath: '',
    };
  }
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      friendlyMessage: '',
      detailCode: '',
      diagnosticPath: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const { friendlyMessage, detailCode, diagnosticPath } = parseErrorForUser(error);
    return {
      hasError: true,
      friendlyMessage,
      detailCode,
      diagnosticPath,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Zai Analytics ErrorBoundary caught error:', error, info.componentStack);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  handleSignOutAndReload = async (): Promise<void> => {
    try {
      await signOut(auth);
    } catch {
      // Ignore sign-out errors during recovery
    }
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-[100dvh] bg-[#0f1412] text-[#e3ece8] flex items-center justify-center p-4">
        <div
          role="alert"
          className="w-full max-w-md bg-[#17201c] border border-[#2e453a] rounded-2xl p-6 sm:p-8 shadow-2xl space-y-5"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#d9a324]/15 border border-[#d9a324]/35 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-[#d9a324]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-mono uppercase tracking-wider text-[#d9a324]">
                {this.state.detailCode}
              </p>
              <h1 className="text-lg font-extrabold text-white mt-0.5">
                Interrupción de sincronización
              </h1>
            </div>
          </div>

          <p className="text-sm text-[#98aba2] leading-relaxed">{this.state.friendlyMessage}</p>

          {this.state.diagnosticPath && (
            <p className="text-[11px] font-mono text-[#98aba2]/80 bg-[#0f1412] border border-[#2e453a]/60 rounded-lg px-3 py-2 break-all">
              {this.state.diagnosticPath}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 px-4 py-2.5 bg-[#bfdd31] hover:bg-[#cde847] text-[#0f1412] rounded-lg text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Recargar aplicación
            </button>
            <button
              type="button"
              onClick={() => void this.handleSignOutAndReload()}
              className="px-4 py-2.5 bg-[#0f1412] hover:bg-[#2e453a]/40 text-[#e3ece8] border border-[#2e453a] rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-4 h-4 text-[#98aba2]" />
              Cambiar cuenta
            </button>
          </div>
        </div>
      </div>
    );
  }
}

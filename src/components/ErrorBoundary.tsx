import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = 'Ocurrió un inconveniente inesperado al sincronizar los datos.';
    if (error?.message) {
      if (error.message.includes('Quota exceeded')) {
        readable =
          'Se alcanzó temporalmente el límite diario de la base de datos. Tu progreso continúa guardado localmente en este dispositivo.';
      } else if (error.message.includes('Missing or insufficient permissions')) {
        readable =
          'No se pudo validar el permiso de acceso de tu sesión. Vuelve a iniciar sesión para sincronizar tu perfil.';
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-12 text-[#141A22] dark:bg-[#0D1117] dark:text-[#E6EDF5]">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#141922]">
            <div className="flex items-center gap-2.5 text-amber-700 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h1 className="font-editorial text-lg font-semibold text-slate-900 dark:text-slate-100">
                No se pudo completar la operación
              </h1>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="mt-5 inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg bg-[#1B3B5F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#142D4A] dark:bg-[#8AB4E8] dark:text-[#0D1117]"
            >
              <RotateCcw className="h-4 w-4" />
              Recargar plataforma
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

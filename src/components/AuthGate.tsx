import React, { useState } from 'react';
import { Moon, ShieldAlert, Sun } from 'lucide-react';
import { signInWithGooglePopup } from '../lib/firebase';

interface AuthGateProps {
  isDark: boolean;
  onToggleTheme: () => void;
  accessDenied?: {
    email: string;
    reason?: 'unverified' | 'not-allowed' | 'firestore-error';
    errorCode?: string;
  } | null;
  onClearAccessDenied?: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  isDark,
  onToggleTheme,
  accessDenied,
  onClearAccessDenied,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg('');
    onClearAccessDenied?.();
    try {
      await signInWithGooglePopup();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('Se cerró la ventana antes de completar el ingreso.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('Permite las ventanas emergentes en tu navegador e inténtalo de nuevo.');
      } else if (
        code === 'auth/invalid-api-key' ||
        code === 'auth/api-key-not-valid.-please-pass-a-valid-api-key.'
      ) {
        setErrorMsg('No se detectó una clave válida en el secreto apiKey_Firebase.');
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMsg('Este dominio aún no está autorizado en Firebase Authentication (censo-hnch).');
      } else {
        setErrorMsg('No se pudo iniciar sesión con Google. Inténtalo nuevamente.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#141A22] dark:bg-[#0D1117] dark:text-[#E6EDF5]">
      <header className="border-b border-slate-200/80 bg-white/95 dark:border-slate-800 dark:bg-[#0D1117]/95">
        <div className="mx-auto flex max-w-[1040px] items-center justify-between px-4 py-3 sm:px-6">
          <span className="font-editorial text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Simulacros ENAM
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-12">
        <div className="w-full rounded-xl border border-slate-200 bg-white p-7 shadow-xs dark:border-slate-800 dark:bg-[#141922]">
          <h1 className="font-editorial text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Ingresar a tu perfil
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Acceso reservado para cuentas autorizadas.
          </p>

          {accessDenied && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                {accessDenied.reason === 'firestore-error' ? (
                  <>
                    <p className="font-semibold">Error de conexión o permisos en Firestore</p>
                    <p className="mt-0.5">
                      Google validó <span className="font-mono">{accessDenied.email}</span>, pero no
                      se pudo consultar la colección <span className="font-mono">allowedUsers</span>
                      {accessDenied.errorCode ? ` (${accessDenied.errorCode})` : ''}. Verifica que
                      las reglas de Firestore estén publicadas en el proyecto{' '}
                      <span className="font-mono">censo-hnch</span> y que el secreto{' '}
                      <span className="font-mono">VITE_FIREBASE_API_KEY</span> corresponda a ese
                      mismo proyecto.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold">Acceso no autorizado</p>
                    <p className="mt-0.5">
                      El correo <span className="font-mono">{accessDenied.email}</span> no está
                      habilitado para ingresar. Solicita autorización al administrador o elige otra
                      cuenta.
                    </p>
                  </>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={handleGoogleSignIn}
            className="mt-6 flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-3 rounded-lg bg-[#1B3B5F] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#142D4A] disabled:cursor-wait disabled:opacity-70 dark:bg-[#8AB4E8] dark:text-[#0D1117] dark:hover:bg-[#A5C6EE]"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.69 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.88s2.59-5.88 5.76-5.88c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.16 14.69 3.25 12.17 3.25c-4.97 0-9 4.03-9 9s4.03 9 9 9c5.19 0 8.63-3.65 8.63-8.79 0-.59-.06-1.04-.15-1.36z"
              />
            </svg>
            {signingIn ? 'Conectando…' : 'Continuar con Google'}
          </button>

          {errorMsg && (
            <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {errorMsg}
            </p>
          )}
        </div>
      </main>
    </div>
  );
};

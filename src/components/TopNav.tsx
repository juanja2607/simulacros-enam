import React from 'react';
import { ArrowLeft, Moon, Sun, User as UserIcon } from 'lucide-react';
import { AppView, UserProfile } from '../types';

interface TopNavProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  profile: UserProfile | null;
  onOpenProfile: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  activeView,
  onNavigate,
  profile,
  onOpenProfile,
  isDark,
  onToggleTheme,
}) => {
  const firstName = profile?.displayName?.split(/\s+/)[0] || 'Perfil';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0D1117]/95">
      <div className="mx-auto flex max-w-[1040px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
        {/* Left: Wordmark + contextual back link */}
        <div className="flex min-w-0 items-center gap-3">
          {activeView !== 'home' ? (
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Inicio</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="font-editorial shrink-0 cursor-pointer whitespace-nowrap text-lg font-semibold tracking-tight text-slate-900 transition-colors hover:text-[#1B3B5F] dark:text-slate-100 dark:hover:text-[#8AB4E8]"
            >
              Simulacros ENAM
            </button>
          )}
        </div>

        {/* Right: Theme toggle + Profile */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            title={isDark ? 'Tema claro' : 'Tema oscuro'}
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-slate-100"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {profile && (
            <button
              type="button"
              onClick={onOpenProfile}
              title={`Perfil: ${profile.displayName}`}
              className="inline-flex h-9 max-w-[150px] shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[#1B3B5F] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-[#8AB4E8]"
            >
              {profile.photoURL ? (
                <img
                  src={profile.photoURL}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="h-5 w-5 shrink-0 rounded-full object-cover"
                />
              ) : (
                <UserIcon className="h-4 w-4 shrink-0 text-[#1B3B5F] dark:text-[#8AB4E8]" />
              )}
              <span className="truncate">{firstName}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

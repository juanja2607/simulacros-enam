import React, { useEffect, useState } from 'react';
import {
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  addAllowedUser,
  ADMIN_EMAILS,
  fetchAllowedUsers,
  isAdminEmail,
  isValidAllowedEmail,
  removeAllowedUser,
  setAllowedUserActive,
} from '../lib/firebaseSync';
import { AllowedUserEntry, StudyModePreference, UserProfile } from '../types';

interface ProfileModalProps {
  profile: UserProfile;
  onClose: () => void;
  onSaveProfile: (patch: {
    displayName: string;
    targetExam: string;
    preferredStudyMode: StudyModePreference;
  }) => Promise<void>;
  onManualSync: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  profile,
  onClose,
  onSaveProfile,
  onManualSync,
  onSignOut,
}) => {
  const isAdmin = isAdminEmail(profile.email);
  const [activeTab, setActiveTab] = useState<'profile' | 'access'>('profile');

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [targetExam, setTargetExam] = useState(profile.targetExam);
  const [preferredStudyMode, setPreferredStudyMode] = useState<StudyModePreference>(
    profile.preferredStudyMode,
  );
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Admin allowlist state
  const [allowedList, setAllowedList] = useState<AllowedUserEntry[]>([]);
  const [loadingAccess, setLoadingAccess] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newNote, setNewNote] = useState('');
  const [addingEmail, setAddingEmail] = useState(false);
  const [accessMsg, setAccessMsg] = useState('');

  useEffect(() => {
    if (!isAdmin || activeTab !== 'access') return;
    let cancelled = false;
    setLoadingAccess(true);
    setAccessMsg('');
    fetchAllowedUsers()
      .then((items) => {
        if (!cancelled) setAllowedList(items);
      })
      .catch(() => {
        if (!cancelled) {
          setAccessMsg('No se pudo cargar la lista. Verifica que las reglas de Firestore estén publicadas.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingAccess(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, activeTab]);

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) return;
    setSaving(true);
    setFeedback('');
    try {
      await onSaveProfile({
        displayName: trimmed.slice(0, 100),
        targetExam: targetExam.trim().slice(0, 100) || 'ENAM 2026',
        preferredStudyMode,
      });
      setFeedback('Perfil actualizado.');
    } catch {
      setFeedback('No se pudo guardar el perfil. Inténtalo nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setFeedback('');
    try {
      await onManualSync();
      setFeedback('Progreso sincronizado con la nube.');
    } catch {
      setFeedback('No se pudo sincronizar en este momento.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSignOutClick = async () => {
    setSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  const handleAddAllowed = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const cleaned = newEmail.trim().toLowerCase();
    if (!isValidAllowedEmail(cleaned)) {
      setAccessMsg('Ingresa un correo electrónico válido.');
      return;
    }
    if (isAdminEmail(cleaned)) {
      setAccessMsg('Ese correo ya es administrador y tiene acceso permanente.');
      return;
    }
    setAddingEmail(true);
    setAccessMsg('');
    try {
      const added = await addAllowedUser(profile.uid, cleaned, newNote.trim());
      setAllowedList((prev) => {
        const filtered = prev.filter((x) => x.email !== added.email);
        return [...filtered, added].sort((a, b) => a.email.localeCompare(b.email));
      });
      setNewEmail('');
      setNewNote('');
      setAccessMsg(`Acceso habilitado para ${added.email}.`);
    } catch {
      setAccessMsg('No se pudo guardar el correo. Verifica las reglas de Firestore.');
    } finally {
      setAddingEmail(false);
    }
  };

  const handleToggleActive = async (entry: AllowedUserEntry) => {
    const nextActive = !entry.active;
    setAccessMsg('');
    try {
      await setAllowedUserActive(profile.uid, entry.email, nextActive, entry.note);
      setAllowedList((prev) =>
        prev.map((item) =>
          item.email === entry.email ? { ...item, active: nextActive } : item,
        ),
      );
    } catch {
      setAccessMsg('No se pudo actualizar el estado del correo.');
    }
  };

  const handleRemoveAllowed = async (email: string) => {
    setAccessMsg('');
    try {
      await removeAllowedUser(email);
      setAllowedList((prev) => prev.filter((item) => item.email !== email));
    } catch {
      setAccessMsg('No se pudo eliminar el correo.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#141922]">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-3">
            {profile.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="h-10 w-10 shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1B3B5F]/10 text-[#1B3B5F] dark:bg-[#8AB4E8]/15 dark:text-[#8AB4E8]">
                <UserIcon className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <h2
                id="profile-modal-title"
                className="font-editorial text-lg font-semibold text-slate-900 dark:text-slate-100"
              >
                Perfil de estudio
              </h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {profile.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Admin-only compact switcher */}
        {isAdmin && (
          <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/70">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`cursor-pointer rounded-md py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'profile'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#141922] dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              Mi perfil
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('access')}
              className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'access'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#141922] dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Accesos
            </button>
          </div>
        )}

        {activeTab === 'profile' ? (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="profile-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Nombre visible
              </label>
              <input
                id="profile-name"
                type="text"
                maxLength={100}
                required
                value={displayName}
                onChange={(ev) => setDisplayName(ev.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1B3B5F] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="profile-target"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Convocatoria objetivo
              </label>
              <input
                id="profile-target"
                type="text"
                maxLength={100}
                value={targetExam}
                onChange={(ev) => setTargetExam(ev.target.value)}
                placeholder="Ej. ENAM Ordinario 2026"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1B3B5F] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Enfoque habitual
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'mixto', label: 'Mixto' },
                    { id: 'simulacro', label: 'Simulacros' },
                    { id: 'tematico', label: 'Temático' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPreferredStudyMode(opt.id)}
                    className={`cursor-pointer rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      preferredStudyMode === opt.id
                        ? 'border-[#1B3B5F] bg-[#1B3B5F] text-white dark:border-[#8AB4E8] dark:bg-[#8AB4E8] dark:text-[#0D1117]'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {feedback && (
              <p className="text-xs font-medium text-[#1B3B5F] dark:text-[#8AB4E8]">{feedback}</p>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={syncing}
                onClick={handleSyncNow}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#1B3B5F] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Sincronizando…' : 'Sincronizar'}
              </button>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-lg bg-[#1B3B5F] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#142D4A] disabled:opacity-60 dark:bg-[#8AB4E8] dark:text-[#0D1117]"
              >
                {saving ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-5 space-y-4">
            <form onSubmit={handleAddAllowed} className="space-y-2.5">
              <input
                type="email"
                required
                maxLength={254}
                value={newEmail}
                onChange={(ev) => setNewEmail(ev.target.value)}
                placeholder="correo@gmail.com"
                aria-label="Correo de Google a autorizar"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1B3B5F] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={120}
                  value={newNote}
                  onChange={(ev) => setNewNote(ev.target.value)}
                  placeholder="Nombre o nota (opcional)"
                  aria-label="Nota opcional"
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1B3B5F] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={addingEmail}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[#1B3B5F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#142D4A] disabled:opacity-60 dark:bg-[#8AB4E8] dark:text-[#0D1117]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {addingEmail ? 'Agregando…' : 'Autorizar'}
                </button>
              </div>
            </form>

            {accessMsg && (
              <p className="text-xs font-medium text-[#1B3B5F] dark:text-[#8AB4E8]">{accessMsg}</p>
            )}

            <div className="rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="divide-y divide-slate-100 border-b border-slate-100 bg-slate-50/70 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/50">
                {ADMIN_EMAILS.map((adminEmail) => (
                  <div
                    key={adminEmail}
                    className="flex items-center justify-between px-3 py-2 text-xs"
                  >
                    <span className="truncate font-mono text-slate-700 dark:text-slate-200">
                      {adminEmail}
                    </span>
                    <span className="shrink-0 font-semibold text-[#1B3B5F] dark:text-[#8AB4E8]">
                      Admin
                    </span>
                  </div>
                ))}
              </div>

              {loadingAccess ? (
                <p className="px-3 py-4 text-center text-xs text-slate-500">Cargando lista…</p>
              ) : allowedList.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  Solo los correos administradores tienen acceso por ahora.
                </p>
              ) : (
                <div className="max-h-52 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                  {allowedList.map((entry) => (
                    <div
                      key={entry.email}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate font-mono ${
                            entry.active
                              ? 'text-slate-800 dark:text-slate-100'
                              : 'text-slate-400 line-through dark:text-slate-500'
                          }`}
                        >
                          {entry.email}
                        </p>
                        {entry.note && (
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {entry.note}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(entry)}
                          className={`cursor-pointer rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                            entry.active
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {entry.active ? 'Activo' : 'Pausado'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveAllowed(entry.email)}
                          aria-label={`Quitar acceso a ${entry.email}`}
                          className="cursor-pointer rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOutClick}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-slate-800 dark:text-slate-400 dark:hover:border-red-900/60 dark:hover:bg-red-950/40 dark:hover:text-red-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            {signingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}
          </button>
        </div>
      </div>
    </div>
  );
};

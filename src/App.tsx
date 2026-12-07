import { useCallback, useEffect, useRef, useState } from 'react';
import { EXAMS_BY_ID, N } from './data/exams';
import { auth, onAuthStateChanged, signOutProfile, User } from './lib/firebase';
import {
  checkEmailAccess,
  clearSyncDocCache,
  ensureUserProfile,
  fetchUserCloudData,
  mergeExamStores,
  rehydrateThematicSession,
  saveThematicHistoryToCloud,
  syncExamToCloud,
  syncThematicStateToCloud,
  updateUserProfileCloud,
} from './lib/firebaseSync';
import { elapsed, gradeExam } from './lib/grading';
import { mergeQuestionOutcomes, recordQuestionAttempt } from './lib/mastery';
import {
  blankRec,
  defaultThematicStore,
  defaultUiPrefs,
  loadAllBanks,
  LoadedBanksMap,
  loadExamStore,
  loadThematicStore,
  loadUiPrefs,
  progressLsKey,
  saveExamStore,
  saveThematicStore,
  saveUiPrefs,
} from './lib/storage';
import {
  AppView,
  AreaCode,
  CompactThematicSession,
  ExamRecord,
  ExamStore,
  StudyModePreference,
  ThematicConfig,
  ThematicHistoryEntry,
  ThematicQuestionItem,
  ThematicSession,
  ThematicStatsStore,
  UiPrefs,
  UserProfile,
} from './types';
import { AuthGate } from './components/AuthGate';
import { ExamWorkspace } from './components/ExamWorkspace';
import { HomeHub } from './components/HomeHub';
import { ProfileModal } from './components/ProfileModal';
import { SimulacrosList } from './components/SimulacrosList';
import { ThematicSessionView } from './components/ThematicSessionView';
import { ThematicSetup } from './components/ThematicSetup';
import { TopNav } from './components/TopNav';

function parseHash(): { view: AppView; examId: string | null } {
  let h = '';
  try {
    h = decodeURIComponent((window.location.hash || '').replace(/^#/, ''));
  } catch {
    h = '';
  }
  if (h && EXAMS_BY_ID[h]) return { view: 'exam', examId: h };
  if (h === 'simulacros') return { view: 'simulacros', examId: null };
  if (h === 'tematico') return { view: 'tematico', examId: null };
  return { view: 'home', examId: null };
}

interface BatchTracker {
  dirty: boolean;
  passedTransitions: number;
}

const SYNC_EVERY_N_QUESTIONS = 2;

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [syncErrorBanner, setSyncErrorBanner] = useState('');
  const [accessDeniedEmail, setAccessDeniedEmail] = useState<string | null>(null);

  const [view, setView] = useState<AppView>('home');
  const [curExamId, setCurExamId] = useState<string | null>(null);
  const [preselectedArea, setPreselectedArea] = useState<AreaCode | null>(null);

  const [examStore, setExamStore] = useState<ExamStore>({ v: 1, ts: 0, ex: {} });
  const [thematicStore, setThematicStore] = useState<ThematicStatsStore>(defaultThematicStore);
  const [uiPrefs, setUiPrefs] = useState<UiPrefs>(defaultUiPrefs);

  const [banks, setBanks] = useState<LoadedBanksMap>({});
  const [saveWarning, setSaveWarning] = useState(false);

  // Refs for synchronous access in batched 2-question sync logic (never double-fires in React)
  const uidRef = useRef<string | null>(null);
  const examStoreRef = useRef<ExamStore>(examStore);
  const thematicStoreRef = useRef<ThematicStatsStore>(thematicStore);
  const banksRef = useRef<LoadedBanksMap>(banks);
  const pendingCompactThematicRef = useRef<CompactThematicSession | null>(null);

  // 2-question batched sync trackers (separate per examId + one for active thematic session)
  const examBatchRef = useRef<Record<string, BatchTracker>>({});
  const thematicBatchRef = useRef<BatchTracker>({ dirty: false, passedTransitions: 0 });

  examStoreRef.current = examStore;
  thematicStoreRef.current = thematicStore;
  banksRef.current = banks;
  uidRef.current = firebaseUser?.uid || null;

  const reportSyncError = useCallback((err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('Quota exceeded')) {
      setSyncErrorBanner(
        'Se alcanzó el límite diario de la nube; tus respuestas continúan guardándose localmente en este dispositivo.',
      );
    } else {
      setSyncErrorBanner(
        'No se pudo sincronizar con la nube en este intento; tus cambios siguen seguros en el almacenamiento local.',
      );
    }
  }, []);

  const refreshAssets = useCallback(async () => {
    const { banks: b } = await loadAllBanks();
    banksRef.current = b;
    setBanks(b);

    // If a cloud compact thematic session arrived before banks finished loading, rehydrate it now
    if (pendingCompactThematicRef.current) {
      const hydrated = rehydrateThematicSession(pendingCompactThematicRef.current, b);
      if (hydrated) {
        pendingCompactThematicRef.current = null;
        const nextT: ThematicStatsStore = {
          ...thematicStoreRef.current,
          activeSession: hydrated,
        };
        thematicStoreRef.current = nextT;
        setThematicStore(nextT);
        saveThematicStore(nextT, uidRef.current || undefined);
      }
    }
  }, []);

  // Load device-local UI preferences + local banks once on mount
  useEffect(() => {
    let active = true;
    (async () => {
      const uPrefs = await loadUiPrefs();
      if (!active) return;
      setUiPrefs(uPrefs);
      const initial = parseHash();
      setView(initial.view);
      setCurExamId(initial.examId);
      await refreshAssets();
    })();
    return () => {
      active = false;
    };
  }, [refreshAssets]);

  // Listen to Firebase Authentication state and hydrate profile + cloud progress once per sign-in
  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (cancelled) return;
      setSyncErrorBanner('');
      examBatchRef.current = {};
      thematicBatchRef.current = { dirty: false, passedTransitions: 0 };
      pendingCompactThematicRef.current = null;

      if (!user) {
        setFirebaseUser(null);
        uidRef.current = null;
        clearSyncDocCache();
        setProfile(null);
        setExamStore({ v: 1, ts: 0, ex: {} });
        setThematicStore(defaultThematicStore());
        setAuthReady(true);
        setProfileLoading(false);
        return;
      }

      setProfileLoading(true);
      setAuthReady(true);

      // 0. Verify that this Google email is authorized before loading or syncing any data
      const access = await checkEmailAccess(user);
      if (cancelled) return;
      if (!access.allowed) {
        setAccessDeniedEmail(access.email || user.email || 'esta cuenta');
        setFirebaseUser(null);
        uidRef.current = null;
        clearSyncDocCache();
        setProfile(null);
        setProfileLoading(false);
        await signOutProfile().catch(() => {});
        return;
      }

      setAccessDeniedEmail(null);
      setFirebaseUser(user);
      uidRef.current = user.uid;

      try {
        // 1. Load device-local per-profile cache immediately
        const [localExams, localThematic] = await Promise.all([
          loadExamStore(user.uid),
          loadThematicStore(user.uid),
        ]);
        if (cancelled) return;
        examStoreRef.current = localExams;
        thematicStoreRef.current = localThematic;
        setExamStore(localExams);
        setThematicStore(localThematic);

        // 2. Ensure Firestore profile exists + fetch cloud progress (one-time reads)
        const userProfile = await ensureUserProfile(user);
        const cloud = await fetchUserCloudData(user.uid);
        if (cancelled) return;
        setProfile(userProfile);

        // 3. Merge cloud data with local per-profile cache (or adopt legacy local progress on brand-new cloud profile)
        let mergedExams = mergeExamStores(localExams, cloud.exams);
        if (!cloud.hasCloudData && Object.keys(mergedExams.ex).length === 0) {
          const legacyExams = await loadExamStore();
          if (Object.keys(legacyExams.ex).length > 0) {
            mergedExams = legacyExams;
            // Persist migrated exams to cloud cleanly
            for (const [exId, rec] of Object.entries(legacyExams.ex)) {
              void syncExamToCloud(user.uid, exId, rec).catch(reportSyncError);
            }
          }
        }
        examStoreRef.current = mergedExams;
        setExamStore(mergedExams);
        saveExamStore(mergedExams, user.uid);

        // Merge thematic history & outcomes + rehydrate active cloud session if available
        let hydratedActive = localThematic.activeSession;
        if (cloud.compactActiveSession) {
          const rebuilt = rehydrateThematicSession(cloud.compactActiveSession, banksRef.current);
          if (rebuilt) {
            hydratedActive = rebuilt;
          } else {
            pendingCompactThematicRef.current = cloud.compactActiveSession;
          }
        } else if (cloud.hasCloudData && !cloud.compactActiveSession) {
          // If cloud explicitly has thematic state with no active session and local wasn't active, keep null
          if (!localThematic.activeSession || localThematic.activeSession.finishedAt > 0) {
            hydratedActive = null;
          }
        }

        const mergedHistoryMap = new Map<string, ThematicHistoryEntry>();
        for (const h of [...cloud.history, ...localThematic.history]) {
          if (!mergedHistoryMap.has(h.id)) mergedHistoryMap.set(h.id, h);
        }
        const mergedHistory = Array.from(mergedHistoryMap.values())
          .sort((a, b) => b.finishedAt - a.finishedAt)
          .slice(0, 40);

        const mergedOutcomes = mergeQuestionOutcomes(
          localThematic.questionOutcomes,
          cloud.questionOutcomes,
        );

        const mergedThematic: ThematicStatsStore = {
          history: mergedHistory,
          questionOutcomes: mergedOutcomes,
          activeSession: hydratedActive,
        };
        thematicStoreRef.current = mergedThematic;
        setThematicStore(mergedThematic);
        saveThematicStore(mergedThematic, user.uid);
      } catch (err) {
        if (!cancelled) {
          reportSyncError(err);
          // Fallback profile object from Auth so user can still work locally
          setProfile({
            uid: user.uid,
            displayName: user.displayName || user.email?.split('@')[0] || 'Estudiante ENAM',
            email: user.email || '',
            photoURL: user.photoURL || '',
            targetExam: 'ENAM 2026',
            preferredStudyMode: 'mixto',
          });
        }
      } finally {
        if (!cancelled) setProfileLoading(false);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [reportSyncError]);

  // Apply dark mode class to <html>
  useEffect(() => {
    const root = document.documentElement;
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const isDark = uiPrefs.theme === 'dark' || (uiPrefs.theme === 'system' && prefersDark);
    root.classList.toggle('dark', isDark);
  }, [uiPrefs.theme]);

  // Hash navigation listener
  useEffect(() => {
    const onHash = () => {
      const next = parseHash();
      setView(next.view);
      setCurExamId(next.examId);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Cross-tab progress sync (scoped to active profile)
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) return;
    const key = progressLsKey(uid);
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === key && ev.newValue) {
        try {
          const parsed = JSON.parse(ev.newValue) as ExamStore;
          if (parsed && parsed.ex && (+parsed.ts || 0) > (+examStoreRef.current.ts || 0)) {
            examStoreRef.current = parsed;
            setExamStore(parsed);
          }
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [firebaseUser?.uid]);

  const navigate = useCallback((nextView: AppView, examId: string | null = null) => {
    setView(nextView);
    setCurExamId(examId);
    const targetHash =
      nextView === 'exam' && examId
        ? `#${examId}`
        : nextView === 'home'
          ? '#inicio'
          : nextView === 'tematico-run'
            ? '#tematico'
            : `#${nextView}`;
    try {
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
    } catch {
      // ignore
    }
    window.scrollTo(0, 0);
  }, []);

  const handleSelectAreaReview = useCallback(
    (area: AreaCode) => {
      setPreselectedArea(area);
      navigate('tematico');
    },
    [navigate],
  );

  const updateUiPrefs = useCallback((patch: Partial<UiPrefs>) => {
    setUiPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveUiPrefs(next);
      return next;
    });
  }, []);

  /**
   * Flushes any pending local changes for a specific exam immediately to Firestore
   * (used when exiting an exam, signing out, or clicking manual sync).
   */
  const flushExamSync = useCallback(
    async (examId: string) => {
      const uid = uidRef.current;
      const tracker = examBatchRef.current[examId];
      const rec = examStoreRef.current.ex[examId];
      if (!uid || !rec || !tracker?.dirty) return;
      tracker.dirty = false;
      tracker.passedTransitions = 0;
      try {
        await syncExamToCloud(uid, examId, rec);
        setSyncErrorBanner('');
      } catch (err) {
        tracker.dirty = true;
        reportSyncError(err);
      }
    },
    [reportSyncError],
  );

  /**
   * Updates an exam record immediately in local storage, and syncs to Firebase
   * strictly every 2 questions passed (or immediately on finish/reset via forceSync).
   */
  const updateExamRecord = useCallback(
    (
      examId: string,
      updater: (prev: ExamRecord) => ExamRecord,
      opts?: { forceSync?: boolean },
    ) => {
      const prevStore = examStoreRef.current;
      const current = prevStore.ex[examId] || blankRec();
      const updated = updater(current);
      const nextStore: ExamStore = {
        ...prevStore,
        ts: Date.now(),
        ex: { ...prevStore.ex, [examId]: updated },
      };

      // 1. Always save locally first (instant persistence)
      examStoreRef.current = nextStore;
      setExamStore(nextStore);
      const ok = saveExamStore(nextStore, uidRef.current || undefined);
      if (!ok) setSaveWarning(true);

      // 1b. If the simulacro just transitioned to finished, record every answered valid question in the mastery curve
      if (!current.done && updated.done > 0) {
        const g = gradeExam(updated, examId);
        const bank = banksRef.current[examId];
        if (g && bank) {
          const prevThematic = thematicStoreRef.current;
          const nextOutcomes = { ...prevThematic.questionOutcomes };
          let recordedAny = false;
          for (let i = 0; i < N; i++) {
            if (g.key[i] === 'X') continue;
            const ans = updated.a[i];
            if (ans === '-') continue;
            const qData = bank[String(i + 1)];
            if (!qData) continue;
            const uidKey = `${examId}:${i + 1}`;
            nextOutcomes[uidKey] = recordQuestionAttempt(
              nextOutcomes[uidKey],
              qData.a,
              ans === g.key[i],
              updated.done,
            );
            recordedAny = true;
          }
          if (recordedAny) {
            const nextThematic: ThematicStatsStore = {
              ...prevThematic,
              questionOutcomes: nextOutcomes,
            };
            thematicStoreRef.current = nextThematic;
            setThematicStore(nextThematic);
            saveThematicStore(nextThematic, uidRef.current || undefined);
            if (uidRef.current) {
              void syncThematicStateToCloud(uidRef.current, nextThematic).catch(reportSyncError);
            }
          }
        }
      }

      // 2. 2-question batched Firebase sync logic
      const uid = uidRef.current;
      if (!uid) return;

      if (!examBatchRef.current[examId]) {
        examBatchRef.current[examId] = { dirty: false, passedTransitions: 0 };
      }
      const tracker = examBatchRef.current[examId];

      const contentChanged =
        updated.a !== current.a ||
        updated.f !== current.f ||
        updated.str !== current.str ||
        updated.exp !== current.exp ||
        updated.key !== current.key ||
        updated.done !== current.done;

      if (contentChanged) {
        tracker.dirty = true;
      }

      const movedToAnotherQuestion = updated.cur !== current.cur;
      if (movedToAnotherQuestion && tracker.dirty) {
        tracker.passedTransitions += 1;
      }

      const shouldSyncNow =
        !!opts?.forceSync ||
        (tracker.dirty && tracker.passedTransitions >= SYNC_EVERY_N_QUESTIONS);

      if (shouldSyncNow) {
        tracker.dirty = false;
        tracker.passedTransitions = 0;
        void syncExamToCloud(uid, examId, updated)
          .then(() => setSyncErrorBanner(''))
          .catch((err) => {
            tracker.dirty = true;
            reportSyncError(err);
          });
      }
    },
    [reportSyncError],
  );

  const pauseOtherExams = useCallback((keepId: string) => {
    const prev = examStoreRef.current;
    let changed = false;
    const nextEx = { ...prev.ex };
    for (const id of Object.keys(nextEx)) {
      if (id !== keepId && nextEx[id].since) {
        nextEx[id] = { ...nextEx[id], used: elapsed(nextEx[id]), since: 0 };
        changed = true;
      }
    }
    if (!changed) return;
    const next: ExamStore = { ...prev, ts: Date.now(), ex: nextEx };
    examStoreRef.current = next;
    setExamStore(next);
    saveExamStore(next, uidRef.current || undefined);
  }, []);

  const handleOpenExam = useCallback(
    (id: string) => {
      if (!EXAMS_BY_ID[id]) return;
      navigate('exam', id);
    },
    [navigate],
  );

  const commitThematicLocal = useCallback((next: ThematicStatsStore) => {
    thematicStoreRef.current = next;
    setThematicStore(next);
    saveThematicStore(next, uidRef.current || undefined);
  }, []);

  const flushThematicSync = useCallback(
    async (storeOverride?: ThematicStatsStore) => {
      const uid = uidRef.current;
      const target = storeOverride || thematicStoreRef.current;
      if (!uid) return;
      if (target.activeSession?.config.isDemo) return;
      thematicBatchRef.current.dirty = false;
      thematicBatchRef.current.passedTransitions = 0;
      try {
        await syncThematicStateToCloud(uid, target);
        setSyncErrorBanner('');
      } catch (err) {
        thematicBatchRef.current.dirty = true;
        reportSyncError(err);
      }
    },
    [reportSyncError],
  );

  const handleStartThematic = useCallback(
    (config: ThematicConfig, items: ThematicQuestionItem[]) => {
      const now = Date.now();
      const session: ThematicSession = {
        id: `th-${now}`,
        startedAt: now,
        finishedAt: 0,
        config,
        items,
        answers: {},
        flagged: {},
        struck: {},
        notes: {},
        revealed: {},
        cur: 0,
        usedMs: 0,
        since: now,
      };
      const nextStore: ThematicStatsStore = {
        ...thematicStoreRef.current,
        activeSession: session,
      };
      thematicBatchRef.current = { dirty: false, passedTransitions: 0 };
      commitThematicLocal(nextStore);
      if (!config.isDemo) {
        void flushThematicSync(nextStore);
      }
      setView('tematico-run');
      window.scrollTo(0, 0);
    },
    [commitThematicLocal, flushThematicSync],
  );

  /**
   * Updates active thematic review immediately in local storage, and syncs to Firebase
   * strictly every 2 questions passed (e.g. Q1->Q2 local only; Q2->Q3 syncs Q1 & Q2).
   */
  const handleUpdateActiveThematic = useCallback(
    (nextSession: ThematicSession) => {
      const prevStore = thematicStoreRef.current;
      const prevSession = prevStore.activeSession;
      const nextStore: ThematicStatsStore = {
        ...prevStore,
        activeSession: nextSession,
      };

      // 1. Immediate local save
      commitThematicLocal(nextStore);

      // 2. Skip cloud for demo sessions or unauthenticated state
      const uid = uidRef.current;
      if (!uid || nextSession.config.isDemo) return;

      const tracker = thematicBatchRef.current;
      const contentChanged =
        !prevSession ||
        nextSession.answers !== prevSession.answers ||
        nextSession.flagged !== prevSession.flagged ||
        nextSession.struck !== prevSession.struck ||
        nextSession.notes !== prevSession.notes ||
        nextSession.revealed !== prevSession.revealed;

      if (contentChanged) {
        tracker.dirty = true;
      }

      const movedToAnotherQuestion = !!prevSession && nextSession.cur !== prevSession.cur;
      if (movedToAnotherQuestion && tracker.dirty) {
        tracker.passedTransitions += 1;
      }

      if (tracker.dirty && tracker.passedTransitions >= SYNC_EVERY_N_QUESTIONS) {
        void flushThematicSync(nextStore);
      }
    },
    [commitThematicLocal, flushThematicSync],
  );

  const handleFinishThematic = useCallback(
    (finalSession: ThematicSession) => {
      const byArea: Partial<Record<AreaCode, { ok: number; total: number }>> = {};
      let correct = 0;
      const prev = thematicStoreRef.current;
      const nextOutcomes = { ...prev.questionOutcomes };

      for (const it of finalSession.items) {
        const ans = finalSession.answers[it.uid];
        const ok = ans === it.correctKey;
        if (!byArea[it.area]) byArea[it.area] = { ok: 0, total: 0 };
        byArea[it.area]!.total++;
        if (ok) {
          correct++;
          byArea[it.area]!.ok++;
        }
        if (!finalSession.config.isDemo && ans) {
          nextOutcomes[it.uid] = recordQuestionAttempt(
            nextOutcomes[it.uid],
            it.area,
            ok,
            finalSession.finishedAt,
          );
        }
      }

      const entry: ThematicHistoryEntry = {
        id: finalSession.id,
        finishedAt: finalSession.finishedAt,
        areas: finalSession.config.areas,
        total: finalSession.items.length,
        correct,
        usedMs: finalSession.usedMs,
        feedbackMode: finalSession.config.feedbackMode,
        byArea,
        isDemo: finalSession.config.isDemo,
      };

      const nextStore: ThematicStatsStore = {
        ...prev,
        activeSession: finalSession,
        questionOutcomes: nextOutcomes,
        history: [entry, ...prev.history].slice(0, 40),
      };

      commitThematicLocal(nextStore);

      const uid = uidRef.current;
      if (uid && !finalSession.config.isDemo) {
        void flushThematicSync(nextStore);
        void saveThematicHistoryToCloud(uid, entry).catch(reportSyncError);
      }
    },
    [commitThematicLocal, flushThematicSync, reportSyncError],
  );

  const handleRetryMissed = useCallback(
    (missedItems: ThematicQuestionItem[], baseSession: ThematicSession) => {
      handleStartThematic(
        {
          ...baseSession.config,
          areas: Array.from(new Set(missedItems.map((i) => i.area))),
          count: missedItems.length,
          feedbackMode: 'instant',
        },
        missedItems,
      );
    },
    [handleStartThematic],
  );

  const handleSaveProfile = useCallback(
    async (patch: {
      displayName: string;
      targetExam: string;
      preferredStudyMode: StudyModePreference;
    }) => {
      if (!profile) return;
      await updateUserProfileCloud(profile.uid, {
        displayName: patch.displayName,
        photoURL: profile.photoURL,
        targetExam: patch.targetExam,
        preferredStudyMode: patch.preferredStudyMode,
      });
      setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
    },
    [profile],
  );

  const handleManualSyncAll = useCallback(async () => {
    const uid = uidRef.current;
    if (!uid) return;
    const dirtyExamIds = Object.keys(examBatchRef.current).filter(
      (id) => examBatchRef.current[id]?.dirty,
    );
    await Promise.all([
      ...dirtyExamIds.map((id) => flushExamSync(id)),
      flushThematicSync(),
    ]);
  }, [flushExamSync, flushThematicSync]);

  const handleSignOut = useCallback(async () => {
    try {
      await handleManualSyncAll();
    } catch {
      // Proceed with sign-out even if offline; local cache stays intact per uid
    }
    setShowProfileModal(false);
    await signOutProfile();
    navigate('home');
  }, [handleManualSyncAll, navigate]);

  const isDarkActive =
    uiPrefs.theme === 'dark' ||
    (uiPrefs.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches);

  // Loading auth state
  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-slate-500 dark:bg-[#0D1117] dark:text-slate-400">
        Verificando sesión…
      </div>
    );
  }

  // Require profile login before accessing platform
  if (!firebaseUser) {
    if (profileLoading) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-slate-500 dark:bg-[#0D1117] dark:text-slate-400">
          Verificando acceso…
        </div>
      );
    }
    return (
      <AuthGate
        isDark={isDarkActive}
        onToggleTheme={() => updateUiPrefs({ theme: isDarkActive ? 'light' : 'dark' })}
        accessDeniedEmail={accessDeniedEmail}
        onClearAccessDenied={() => setAccessDeniedEmail(null)}
      />
    );
  }

  if (profileLoading && !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-slate-500 dark:bg-[#0D1117] dark:text-slate-400">
        Cargando tu perfil y progreso guardado…
      </div>
    );
  }

  // Dedicated full-screen workspaces
  if (view === 'exam' && curExamId && EXAMS_BY_ID[curExamId]) {
    return (
      <ExamWorkspace
        examId={curExamId}
        record={examStore.ex[curExamId] || blankRec()}
        banks={banks}
        onUpdateRecord={updateExamRecord}
        onFlushExam={(id) => {
          void flushExamSync(id);
        }}
        onPauseOthers={pauseOtherExams}
        onBankUploaded={refreshAssets}
        onBack={() => navigate('simulacros')}
      />
    );
  }

  if (view === 'tematico-run' && thematicStore.activeSession) {
    return (
      <ThematicSessionView
        session={thematicStore.activeSession}
        onUpdateSession={handleUpdateActiveThematic}
        onFinishSession={handleFinishThematic}
        onRetryMissed={handleRetryMissed}
        onExitToSetup={() => {
          const s = thematicStoreRef.current.activeSession;
          if (s && s.finishedAt > 0) {
            const nextStore: ThematicStatsStore = {
              ...thematicStoreRef.current,
              activeSession: null,
            };
            commitThematicLocal(nextStore);
            void flushThematicSync(nextStore);
          } else if (s) {
            const paused: ThematicSession =
              s.since > 0
                ? { ...s, usedMs: s.usedMs + Math.max(0, Date.now() - s.since), since: 0 }
                : s;
            const nextStore: ThematicStatsStore = {
              ...thematicStoreRef.current,
              activeSession: paused,
            };
            commitThematicLocal(nextStore);
            if (thematicBatchRef.current.dirty || s.since > 0) {
              void flushThematicSync(nextStore);
            }
          }
          navigate('tematico');
        }}
        onExitHome={() => {
          const s = thematicStoreRef.current.activeSession;
          if (s && s.finishedAt > 0) {
            const nextStore: ThematicStatsStore = {
              ...thematicStoreRef.current,
              activeSession: null,
            };
            commitThematicLocal(nextStore);
            void flushThematicSync(nextStore);
          } else if (s && thematicBatchRef.current.dirty) {
            void flushThematicSync(thematicStoreRef.current);
          }
          navigate('home');
        }}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#141A22] dark:bg-[#0D1117] dark:text-[#E6EDF5]">
      {saveWarning && (
        <p className="border-b border-red-200 bg-red-50 px-4 py-2 text-center text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-300">
          Este navegador limita el guardado en localStorage; el progreso se mantiene en memoria/IndexedDB durante esta sesión.
        </p>
      )}
      {syncErrorBanner && (
        <p className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          {syncErrorBanner}
        </p>
      )}

      <TopNav
        activeView={view}
        onNavigate={(v) => {
          setPreselectedArea(null);
          navigate(v);
        }}
        profile={profile}
        onOpenProfile={() => setShowProfileModal(true)}
        isDark={isDarkActive}
        onToggleTheme={() => updateUiPrefs({ theme: isDarkActive ? 'light' : 'dark' })}
      />

      <main className="flex-1">
        {view === 'home' && (
          <HomeHub
            examStore={examStore}
            thematicStore={thematicStore}
            banks={banks}
            onNavigate={(v) => {
              setPreselectedArea(null);
              navigate(v);
            }}
            onSelectArea={handleSelectAreaReview}
            onOpenExam={handleOpenExam}
            onResumeThematic={() => setView('tematico-run')}
          />
        )}

        {view === 'simulacros' && (
          <SimulacrosList
            examStore={examStore}
            banks={banks}
            onOpenExam={handleOpenExam}
          />
        )}

        {view === 'tematico' && (
          <ThematicSetup
            banks={banks}
            examStore={examStore}
            thematicStore={thematicStore}
            initialArea={preselectedArea}
            onStartSession={handleStartThematic}
            onResumeActive={() => setView('tematico-run')}
            onDiscardActive={() => {
              const nextStore: ThematicStatsStore = {
                ...thematicStoreRef.current,
                activeSession: null,
              };
              thematicBatchRef.current = { dirty: false, passedTransitions: 0 };
              commitThematicLocal(nextStore);
              void flushThematicSync(nextStore);
            }}
            onBanksUploaded={refreshAssets}
          />
        )}
      </main>

      {showProfileModal && profile && (
        <ProfileModal
          profile={profile}
          onClose={() => setShowProfileModal(false)}
          onSaveProfile={handleSaveProfile}
          onManualSync={handleManualSyncAll}
          onSignOut={handleSignOut}
        />
      )}

      {/* Minimal Footer */}
      <footer className="mt-10 border-t border-slate-200/80 dark:border-slate-800">
        <div className="mx-auto flex max-w-[1040px] items-center justify-between px-4 py-4 text-xs text-slate-400 sm:px-6 dark:text-slate-500">
          <span>Simulacros ENAM · ASPEFAM Perú</span>
          <a
            href="https://www.aspefam.org.pe/enam/procesos_anteriores.htm"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-slate-600 hover:underline dark:hover:text-slate-300"
          >
            Procesos anteriores
          </a>
        </div>
      </footer>
    </div>
  );
}

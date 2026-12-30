import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { DEMO_PROFILE, DEMO_MATCHES, DEMO_APPLICATIONS, DEMO_RESUMES } from '../data/demoData';
import {
  loadApiSettings,
  saveApiSettings,
  fetchCombinedLiveJobs,
  normalizePayText,
} from '../services/freeApis';
import { candidateAPI, savedJobsAPI, authAPI } from '../services/api';
import { computeMatchForProfile } from '../utils/matching';

const AppContext = createContext(null);

const DEMO_MATCH_URL_BY_JOB_ID = Object.fromEntries(
  DEMO_MATCHES.map((m) => [String(m.job_id), m.job?.application_url || null])
);

const EMPTY_REAL_PROFILE = {
  full_name: '',
  email: '',
  degree: '',
  specialization: '',
  institution: '',
  cgpa: null,
  graduation_year: null,
  technical_skills: [],
  preferences: {
    locations: [],
    min_package: 400000,
    max_package: 1500000,
    job_types: ['Full-time'],
  },
  onboarding_completed: false,
};

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function clearDemoStorage() {
  Object.keys(localStorage)
    .filter((k) => k.startsWith('recruitos_demo_'))
    .forEach((k) => localStorage.removeItem(k));
}

function normalizeDemoApps(apps) {
  return (Array.isArray(apps) ? apps : []).map((a) => ({
    ...a,
    status: a.status === 'applied' || a.status === 'shortlisted' || a.status === 'interview_scheduled' ? 'applied' : 'saved',
    source: a.source || 'curated',
    is_demo: a.is_demo ?? (a.source !== 'remotive' && a.source !== 'arbeitnow'),
    application_url: a.application_url || DEMO_MATCH_URL_BY_JOB_ID[String(a.job_id)] || null,
    saved_at: a.saved_at || a.applied_at || new Date().toISOString(),
  }));
}

export function normalizeJobKey(job = {}) {
  const rawUrl = job.application_url;
  if (rawUrl && typeof rawUrl === 'string') {
    try {
      const u = new URL(rawUrl.trim());
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref'].forEach((p) =>
        u.searchParams.delete(p)
      );
      return `url:${u.origin.toLowerCase()}${u.pathname.replace(/\/+$/, '').toLowerCase()}${u.search}`;
    } catch {
      // fall through
    }
  }
  const company = String(job.company_name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const title = String(job.title || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return `ct:${company}|${title}`;
}

export function AppProvider({ children }) {
  const [isAuthenticated, setIsAuthenticated] = useState(() => Boolean(localStorage.getItem('token')));
  const [isDemoMode, setIsDemoMode] = useState(() => localStorage.getItem('demo_mode') === 'true');
  const [apiSettings, setApiSettingsState] = useState(() => loadApiSettings());
  const [authReady, setAuthReady] = useState(() => !localStorage.getItem('token') || localStorage.getItem('demo_mode') === 'true');

  // Demo keys (only used when isDemoMode === true)
  const demoKeys = {
    profile: 'recruitos_demo_profile',
    apps: 'recruitos_demo_saved_jobs',
    resumes: 'recruitos_demo_resumes',
    swiped: 'recruitos_demo_swiped_ids',
    swipedKeys: 'recruitos_demo_swiped_keys',
    history: 'recruitos_demo_swipe_history',
  };

  const [demoProfile, setDemoProfileState] = useState(() =>
    localStorage.getItem('demo_mode') === 'true' ? readStorage(demoKeys.profile, DEMO_PROFILE) : EMPTY_REAL_PROFILE
  );
  const [demoApplications, setDemoApplicationsState] = useState(() =>
    localStorage.getItem('demo_mode') === 'true'
      ? normalizeDemoApps(readStorage(demoKeys.apps, DEMO_APPLICATIONS))
      : []
  );
  const [demoResumes, setDemoResumesState] = useState(() =>
    localStorage.getItem('demo_mode') === 'true' ? readStorage(demoKeys.resumes, DEMO_RESUMES) : []
  );
  const [swipedIds, setSwipedIdsState] = useState(() =>
    localStorage.getItem('demo_mode') === 'true' ? readStorage(demoKeys.swiped, []) : []
  );
  const [swipedKeys, setSwipedKeysState] = useState(() =>
    localStorage.getItem('demo_mode') === 'true' ? readStorage(demoKeys.swipedKeys, []) : []
  );
  const [swipeHistory, setSwipeHistoryState] = useState(() =>
    localStorage.getItem('demo_mode') === 'true' ? readStorage(demoKeys.history, []) : []
  );

  const [rawLiveJobs, setRawLiveJobs] = useState([]);
  const [liveJobsStatus, setLiveJobsStatus] = useState('idle'); // idle | loading | ready | error
  const [liveJobsError, setLiveJobsError] = useState('');

  // Recompute match scores reactively whenever the user's real profile changes!
  const liveJobs = useMemo(() => {
    return rawLiveJobs
      .map((item) => computeMatchForProfile(item, demoProfile))
      .sort((a, b) => (b.match_score ?? -1) - (a.match_score ?? -1));
  }, [rawLiveJobs, demoProfile]);

  // Load strictly user-scoped data from backend SQLite + Fernet API for real authenticated users
  const refreshUserData = useCallback(async () => {
    const token = localStorage.getItem('token');
    const demo = localStorage.getItem('demo_mode') === 'true';
    if (!token || demo || token === 'demo-token') {
      setAuthReady(true);
      return;
    }
    try {
      const [profileRes, resumesRes, savedRes, swipesRes] = await Promise.all([
        candidateAPI.getProfile(),
        candidateAPI.getResumes(),
        savedJobsAPI.list(),
        savedJobsAPI.listSwipes(),
      ]);
      setDemoProfileState({ ...EMPTY_REAL_PROFILE, ...(profileRes.data || {}) });
      setDemoResumesState(Array.isArray(resumesRes.data) ? resumesRes.data : []);
      setDemoApplicationsState(Array.isArray(savedRes.data) ? savedRes.data : []);

      const swipesList = Array.isArray(swipesRes.data) ? swipesRes.data : [];
      setSwipedIdsState(swipesList.map((s) => String(s.external_id)));
      setSwipedKeysState(swipesList.map((s) => s.job_key));
      setSwipeHistoryState(
        swipesList.slice(0, 25).map((s) => ({
          id: String(s.external_id),
          jobKey: s.job_key,
          action: s.action,
          matchId: s.external_id,
          at: s.created_at,
        }))
      );
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem('token');
        setIsAuthenticated(false);
      }
      setDemoProfileState(EMPTY_REAL_PROFILE);
      setDemoResumesState([]);
      setDemoApplicationsState([]);
      setSwipedIdsState([]);
      setSwipedKeysState([]);
      setSwipeHistoryState([]);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated && !isDemoMode) {
      setAuthReady(false);
      refreshUserData();
    } else if (isDemoMode) {
      setDemoProfileState(readStorage(demoKeys.profile, DEMO_PROFILE));
      setDemoApplicationsState(normalizeDemoApps(readStorage(demoKeys.apps, DEMO_APPLICATIONS)));
      setDemoResumesState(readStorage(demoKeys.resumes, DEMO_RESUMES));
      setSwipedIdsState(readStorage(demoKeys.swiped, []));
      setSwipedKeysState(readStorage(demoKeys.swipedKeys, []));
      setSwipeHistoryState(readStorage(demoKeys.history, []));
      setAuthReady(true);
    } else {
      setAuthReady(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, isDemoMode, refreshUserData]);

  const updateApiSettings = useCallback((partial) => {
    const next = saveApiSettings(partial);
    setApiSettingsState(next);
    return next;
  }, []);

  const enterDemoMode = useCallback(() => {
    localStorage.setItem('demo_mode', 'true');
    localStorage.setItem('token', 'demo-token');
    setIsDemoMode(true);
    setIsAuthenticated(true);
  }, []);

  const loginWithToken = useCallback((token) => {
    localStorage.setItem('demo_mode', 'false');
    localStorage.setItem('token', token);
    // Reset in-memory state immediately so no previous user's data ever flashes
    setDemoProfileState(EMPTY_REAL_PROFILE);
    setDemoResumesState([]);
    setDemoApplicationsState([]);
    setSwipedIdsState([]);
    setSwipedKeysState([]);
    setSwipeHistoryState([]);
    setIsDemoMode(false);
    setAuthReady(false);
    setIsAuthenticated(true);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('demo_mode');
    setDemoProfileState(EMPTY_REAL_PROFILE);
    setDemoResumesState([]);
    setDemoApplicationsState([]);
    setSwipedIdsState([]);
    setSwipedKeysState([]);
    setSwipeHistoryState([]);
    setIsDemoMode(false);
    setIsAuthenticated(false);
  }, []);

  const setDemoProfile = useCallback(
    (profile) => {
      setDemoProfileState(profile);
      if (isDemoMode) writeStorage(demoKeys.profile, profile);
    },
    [isDemoMode, demoKeys.profile]
  );

  // Save a job as "Interested" (never auto-applies, never auto-sends)
  const saveJob = useCallback(
    (match) => {
      const job = match.job || {};
      const jobKey = match._dedupeKey || normalizeJobKey(job);
      const isSample = isDemoMode && match.source === 'curated';
      const localItem = {
        id: `saved-${match.id}`,
        job_id: match.job_id ?? match.id,
        job_key: jobKey,
        match_id: match.id,
        company_name: job.company_name || 'Company',
        job_title: job.title || 'Software Role',
        location: job.location || null,
        work_type: job.work_type || null,
        package_text: normalizePayText(job.package_min, job.package_max, job.salary_text),
        status: 'saved',
        saved_at: new Date().toISOString(),
        applied_at: null,
        email_sent: false,
        portal_applied: false,
        match_score: typeof match.match_score === 'number' ? match.match_score : null,
        application_url: job.application_url || null,
        source: match.source || 'live',
        required_skills: job.required_skills || [],
        description_excerpt: job.description || '',
        full_description: job.full_description || job.description || '',
        recruiter_contact: job.recruiter_contact || null,
        is_demo: isSample,
        dedupe_key: jobKey,
      };

      setDemoApplicationsState((prev) => {
        const next = [
          localItem,
          ...prev.filter((a) => (a.job_key || a.dedupe_key || normalizeJobKey({ application_url: a.application_url, company_name: a.company_name, title: a.job_title })) !== jobKey),
        ];
        if (isDemoMode) writeStorage(demoKeys.apps, next);
        return next;
      });

      if (!isDemoMode) {
        savedJobsAPI
          .save({
            job_key: jobKey,
            external_id: String(match.job_id ?? match.id),
            company_name: localItem.company_name,
            job_title: localItem.job_title,
            location: localItem.location,
            work_type: localItem.work_type,
            package_text: localItem.package_text,
            application_url: localItem.application_url,
            source: localItem.source,
            required_skills: localItem.required_skills,
            description_excerpt: localItem.description_excerpt,
            full_description: localItem.full_description,
            recruiter_email: job.recruiter_email || null,
            match_score: localItem.match_score,
          })
          .then((res) => {
            if (res.data) {
              setDemoApplicationsState((prev) =>
                prev.map((a) => (a.job_key === jobKey || a.dedupe_key === jobKey ? res.data : a))
              );
            }
          })
          .catch(() => {});
      }

      return localItem;
    },
    [isDemoMode, demoKeys.apps]
  );

  const addDemoApplication = saveJob;

  const removeSavedJob = useCallback(
    (idOrKey) => {
      let target = null;
      setDemoApplicationsState((prev) => {
        target = prev.find(
          (a) =>
            String(a.id) === String(idOrKey) ||
            String(a.job_id) === String(idOrKey) ||
            String(a.match_id) === String(idOrKey) ||
            a.job_key === idOrKey
        );
        const next = prev.filter((a) => a !== target);
        if (isDemoMode) writeStorage(demoKeys.apps, next);
        return next;
      });

      if (!isDemoMode && target) {
        if (typeof target.id === 'number') {
          savedJobsAPI.remove(target.id).catch(() => {});
        } else if (target.job_key) {
          savedJobsAPI.removeByKey(target.job_key).catch(() => {});
        }
      }
    },
    [isDemoMode, demoKeys.apps]
  );

  const updateDemoApplicationStatus = useCallback(
    (id, status) => {
      const clean = status === 'applied' ? 'applied' : 'saved';
      setDemoApplicationsState((prev) => {
        const next = prev.map((a) =>
          String(a.id) === String(id)
            ? {
                ...a,
                status: clean,
                applied_at: clean === 'applied' ? a.applied_at || new Date().toISOString() : null,
                portal_applied: clean === 'applied',
              }
            : a
        );
        if (isDemoMode) writeStorage(demoKeys.apps, next);
        return next;
      });
      if (!isDemoMode && typeof id === 'number') {
        savedJobsAPI.updateStatus(id, clean).catch(() => {});
      }
    },
    [isDemoMode, demoKeys.apps]
  );

  const addDemoResume = useCallback(
    (resume) => {
      setDemoResumesState((prev) => {
        const next = [resume, ...prev.filter((r) => r.id !== resume.id)];
        if (isDemoMode) writeStorage(demoKeys.resumes, next);
        return next;
      });
    },
    [isDemoMode, demoKeys.resumes]
  );

  const removeResume = useCallback(
    async (resumeId) => {
      if (!isDemoMode && typeof resumeId === 'number') {
        await candidateAPI.deleteResume(resumeId);
      }
      setDemoResumesState((prev) => {
        const next = prev.filter((r) => r.id !== resumeId);
        if (isDemoMode) writeStorage(demoKeys.resumes, next);
        return next;
      });
    },
    [isDemoMode, demoKeys.resumes]
  );

  const markSwiped = useCallback(
    (id, jobKey = null, action = 'skip', matchSnapshot = null) => {
      setSwipedIdsState((prev) => {
        const next = Array.from(new Set([...prev, String(id)]));
        if (isDemoMode) writeStorage(demoKeys.swiped, next);
        return next;
      });
      if (jobKey) {
        setSwipedKeysState((prev) => {
          const next = Array.from(new Set([...prev, jobKey]));
          if (isDemoMode) writeStorage(demoKeys.swipedKeys, next);
          return next;
        });
      }
      setSwipeHistoryState((prev) => {
        const entry = {
          id: String(id),
          jobKey,
          action,
          matchId: matchSnapshot?.id ?? id,
          at: Date.now(),
        };
        const next = [entry, ...prev].slice(0, 25);
        if (isDemoMode) writeStorage(demoKeys.history, next);
        return next;
      });
      if (!isDemoMode && jobKey) {
        savedJobsAPI
          .recordSwipe({ job_key: jobKey, external_id: String(id), action })
          .catch(() => {});
      }
    },
    [isDemoMode, demoKeys.swiped, demoKeys.swipedKeys, demoKeys.history]
  );

  const undoLastSwipe = useCallback(() => {
    const [last, ...rest] = swipeHistory;
    if (!last) return null;
    setSwipeHistoryState(rest);
    if (isDemoMode) writeStorage(demoKeys.history, rest);

    setSwipedIdsState((prev) => {
      const next = prev.filter((x) => String(x) !== String(last.id));
      if (isDemoMode) writeStorage(demoKeys.swiped, next);
      return next;
    });
    if (last.jobKey) {
      setSwipedKeysState((prev) => {
        const next = prev.filter((k) => k !== last.jobKey);
        if (isDemoMode) writeStorage(demoKeys.swipedKeys, next);
        return next;
      });
      if (!isDemoMode) {
        savedJobsAPI.undoSwipe(last.jobKey).catch(() => {});
      }
    }
    if (last.action === 'interested') {
      removeSavedJob(last.jobKey || last.matchId);
    }
    return last;
  }, [swipeHistory, isDemoMode, demoKeys.history, demoKeys.swiped, demoKeys.swipedKeys, removeSavedJob]);

  const resetSwipes = useCallback(() => {
    setSwipedIdsState([]);
    setSwipedKeysState([]);
    setSwipeHistoryState([]);
    if (isDemoMode) {
      writeStorage(demoKeys.swiped, []);
      writeStorage(demoKeys.swipedKeys, []);
      writeStorage(demoKeys.history, []);
    }
  }, [isDemoMode, demoKeys.swiped, demoKeys.swipedKeys, demoKeys.history]);

  const deleteMyData = useCallback(
    async ({ deleteAccount = false } = {}) => {
      if (isDemoMode) {
        clearDemoStorage();
        setDemoProfileState(DEMO_PROFILE);
        setDemoResumesState([]);
        setDemoApplicationsState([]);
        setSwipedIdsState([]);
        setSwipedKeysState([]);
        setSwipeHistoryState([]);
        if (deleteAccount) logout();
        return { deleted: true, account_deleted: deleteAccount };
      }

      const res = deleteAccount
        ? await authAPI.deleteAccount()
        : await candidateAPI.deleteAllData();

      setDemoProfileState((prev) => ({
        ...EMPTY_REAL_PROFILE,
        full_name: deleteAccount ? '' : prev.full_name,
        email: deleteAccount ? '' : prev.email,
      }));
      setDemoResumesState([]);
      setDemoApplicationsState([]);
      setSwipedIdsState([]);
      setSwipedKeysState([]);
      setSwipeHistoryState([]);
      if (deleteAccount) logout();
      return res.data;
    },
    [isDemoMode, logout]
  );

  const refreshLiveJobs = useCallback(async (skillsOverride) => {
    setLiveJobsStatus('loading');
    setLiveJobsError('');
    try {
      const skills = skillsOverride ?? demoProfile.technical_skills ?? [];
      const fetched = await fetchCombinedLiveJobs(skills);
      setRawLiveJobs(fetched);
      setLiveJobsStatus('ready');
      return fetched;
    } catch (err) {
      setLiveJobsError(err?.message || 'Unable to load live jobs right now.');
      setLiveJobsStatus('error');
      return [];
    }
  }, [demoProfile.technical_skills]);

  useEffect(() => {
    refreshLiveJobs([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onboardingCompleted = isDemoMode ? true : Boolean(demoProfile?.onboarding_completed);

  return (
    <AppContext.Provider
      value={{
        isAuthenticated,
        setIsAuthenticated,
        authReady,
        isDemoMode,
        onboardingCompleted,
        enterDemoMode,
        loginWithToken,
        logout,
        refreshUserData,
        apiSettings,
        updateApiSettings,
        demoProfile,
        setDemoProfile,
        demoMatches: isDemoMode ? DEMO_MATCHES : [],
        demoApplications,
        saveJob,
        addDemoApplication,
        removeSavedJob,
        updateDemoApplicationStatus,
        demoResumes,
        addDemoResume,
        removeResume,
        deleteMyData,
        swipedIds,
        swipedKeys,
        swipeHistory,
        markSwiped,
        undoLastSwipe,
        resetSwipes,
        liveJobs,
        liveJobsStatus,
        liveJobsError,
        refreshLiveJobs,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

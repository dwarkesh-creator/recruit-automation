import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { DEMO_PROFILE, DEMO_MATCHES, DEMO_APPLICATIONS, DEMO_RESUMES } from '../data/demoData';
import { loadApiSettings, saveApiSettings, fetchCombinedLiveJobs, formatINRPackage } from '../services/freeApis';

const AppContext = createContext(null);

const PROFILE_KEY = 'recruitos_demo_profile';
const APPS_KEY = 'recruitos_demo_apps';
const RESUMES_KEY = 'recruitos_demo_resumes';
const SWIPED_KEY = 'recruitos_swiped_ids';

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function AppProvider({ children }) {
  const [isAuthenticated, setIsAuthenticated] = useState(() => Boolean(localStorage.getItem('token')));
  const [isDemoMode, setIsDemoMode] = useState(() => localStorage.getItem('demo_mode') === 'true');
  const [apiSettings, setApiSettingsState] = useState(() => loadApiSettings());

  const [demoProfile, setDemoProfileState] = useState(() => readStorage(PROFILE_KEY, DEMO_PROFILE));
  const [demoApplications, setDemoApplicationsState] = useState(() => readStorage(APPS_KEY, DEMO_APPLICATIONS));
  const [demoResumes, setDemoResumesState] = useState(() => readStorage(RESUMES_KEY, DEMO_RESUMES));
  const [swipedIds, setSwipedIdsState] = useState(() => readStorage(SWIPED_KEY, []));

  const [liveJobs, setLiveJobs] = useState([]);
  const [liveJobsStatus, setLiveJobsStatus] = useState('idle'); // idle | loading | ready | error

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
    setIsDemoMode(false);
    setIsAuthenticated(true);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('demo_mode');
    setIsDemoMode(false);
    setIsAuthenticated(false);
  }, []);

  const setDemoProfile = useCallback((profile) => {
    setDemoProfileState(profile);
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  }, []);

  const addDemoApplication = useCallback((match, { sendEmail = false, customMessage = '' } = {}) => {
    const job = match.job || {};
    const newApp = {
      id: Date.now(),
      job_id: match.job_id,
      company_name: job.company_name || 'Company',
      job_title: job.title || 'Software Role',
      location: job.location || 'Remote',
      package_text: formatINRPackage(job.package_min, job.package_max, job.salary_text),
      status: sendEmail ? 'applied' : 'pending',
      applied_at: new Date().toISOString(),
      email_sent: Boolean(sendEmail),
      portal_applied: true,
      match_score: match.match_score || 82,
      notes: customMessage ? `Outreach note: "${customMessage.slice(0, 90)}"` : 'Submitted via RecruitOS Swipe Deck.',
      application_url: job.application_url,
      source: match.source || 'curated',
    };
    setDemoApplicationsState((prev) => {
      const next = [newApp, ...prev.filter((a) => String(a.job_id) !== String(newApp.job_id))];
      localStorage.setItem(APPS_KEY, JSON.stringify(next));
      return next;
    });
    return newApp;
  }, []);

  const updateDemoApplicationStatus = useCallback((id, status, notes) => {
    setDemoApplicationsState((prev) => {
      const next = prev.map((a) => (a.id === id ? { ...a, status, notes: notes ?? a.notes } : a));
      localStorage.setItem(APPS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const addDemoResume = useCallback((resume) => {
    setDemoResumesState((prev) => {
      const next = [resume, ...prev];
      localStorage.setItem(RESUMES_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const markSwiped = useCallback((id) => {
    setSwipedIdsState((prev) => {
      const next = Array.from(new Set([...prev, String(id)]));
      localStorage.setItem(SWIPED_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const resetSwipes = useCallback(() => {
    setSwipedIdsState([]);
    localStorage.setItem(SWIPED_KEY, JSON.stringify([]));
  }, []);

  const refreshLiveJobs = useCallback(async (skillsOverride) => {
    setLiveJobsStatus('loading');
    try {
      const skills = skillsOverride || demoProfile.technical_skills || [];
      const fetched = await fetchCombinedLiveJobs(skills);
      setLiveJobs(fetched);
      setLiveJobsStatus(fetched.length > 0 ? 'ready' : 'error');
      return fetched;
    } catch {
      setLiveJobsStatus('error');
      return [];
    }
  }, [demoProfile.technical_skills]);

  // Fetch free live public jobs once in background so ticker & swipe deck feel truly alive
  useEffect(() => {
    refreshLiveJobs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AppContext.Provider
      value={{
        isAuthenticated,
        setIsAuthenticated,
        isDemoMode,
        enterDemoMode,
        loginWithToken,
        logout,
        apiSettings,
        updateApiSettings,
        demoProfile,
        setDemoProfile,
        demoMatches: DEMO_MATCHES,
        demoApplications,
        addDemoApplication,
        updateDemoApplicationStatus,
        demoResumes,
        addDemoResume,
        swipedIds,
        markSwiped,
        resetSwipes,
        liveJobs,
        liveJobsStatus,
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

import axios from 'axios';

// Uses Vite dev proxy (/api/v1 -> http://127.0.0.1:8000/api/v1) in dev, or explicit VITE_API_URL in production
const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 12000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token && token !== 'demo-token') {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const isDemo = localStorage.getItem('demo_mode') === 'true';
    if (error.response?.status === 401 && !isDemo) {
      localStorage.removeItem('token');
    }
    return Promise.reject(error);
  }
);

// Auth APIs
export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) =>
    api.post('/auth/login', data, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    }),
  getMe: () => api.get('/auth/me'),
  deleteAccount: () => api.post('/auth/delete'),
};

// Candidate & Resume APIs (encrypted at rest, strictly user-scoped)
export const candidateAPI = {
  createProfile: (data) => api.post('/candidates/profile', data),
  getProfile: () => api.get('/candidates/profile'),
  uploadResume: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/candidates/resume/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
  },
  getResumes: () => api.get('/candidates/resume'),
  deleteResume: (resumeId) => api.delete(`/candidates/resume/${resumeId}`),
  downloadResume: (resumeId) =>
    api.get(`/candidates/resume/${resumeId}/download`, { responseType: 'blob' }),
  tailorResume: (jobPayload) => api.post('/candidates/resume/tailor', jobPayload),
  getBaseResume: () => api.get('/candidates/resume/base'),
  uploadBaseResume: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/candidates/resume/base', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
  },
  analyzeResumeForJob: (jobPayload) => api.post('/candidates/resume/tailor/analyze', jobPayload, { timeout: 90000 }),
  // Backend may make two bounded Gemini attempts (30s each) before returning the local fallback.
  generateTailoredResume: (payload) => api.post('/candidates/resume/tailor/generate', payload, { timeout: 90000 }),
  acceptTailoredResume: (payload) => api.post('/candidates/resume/tailor/accept', payload, { timeout: 240000 }),
  exportTailoredDocx: (payload) => api.post('/candidates/resume/tailor/export/docx', payload, { responseType: 'blob' }),
  deleteAllData: () => api.delete('/account/data'),
};

// Saved Jobs & Swipes APIs (persisted per user, never auto-applied)
export const savedJobsAPI = {
  list: () => api.get('/saved-jobs'),
  save: (payload) => api.post('/saved-jobs', payload),
  updateStatus: (id, status) => api.patch(`/saved-jobs/${id}`, { status }),
  updateDates: (id, dates) => api.patch(`/saved-jobs/${id}/dates`, dates),
  remove: (id) => api.delete(`/saved-jobs/${id}`),
  removeByKey: (jobKey) => api.delete(`/saved-jobs/by-key/${encodeURIComponent(jobKey)}`),
  listSwipes: () => api.get('/swipes'),
  recordSwipe: (payload) => api.post('/swipes', payload),
  undoSwipe: (jobKey) => api.delete(`/swipes/by-key/${encodeURIComponent(jobKey)}`),
  findRecruiterContact: (payload) => api.post('/recruiter-contacts/find', payload, { timeout: 45000 }),
  confirmRecruiterContact: (payload) => api.post('/recruiter-contacts/confirm', payload),
};

export const emailAPI = {
  connectGmail: () => api.post('/gmail/connect'),
  gmailStatus: () => api.get('/gmail/status'),
  disconnectGmail: () => api.delete('/gmail/connection'),
  getDraft: (jobKey) => api.get('/email-drafts', { params: { job_key: jobKey } }),
  saveDraft: (payload) => api.put('/email-drafts', payload),
  send: (payload) => api.post('/email-drafts/send', payload, { timeout: 30000 }),
};

// Legacy stubs retained for compatibility with any existing imports
export const jobsAPI = {
  getJobs: (params) => api.get('/jobs/', { params }),
  getJob: (jobId) => api.get(`/jobs/${jobId}`),
  getCompanies: () => api.get('/jobs/companies/list'),
  getLocations: () => api.get('/jobs/locations/list'),
};

export const matchingAPI = {
  getFeed: (params) => api.get('/matching/feed', { params }),
  swipe: (matchId, direction) =>
    api.post(`/matching/swipe/${matchId}`, null, { params: { direction } }),
  refreshMatches: () => api.post('/matching/refresh-matches'),
};

export const applicationsAPI = {
  apply: (data) => api.post('/applications/apply', data),
  getMyApplications: () => api.get('/applications/'),
  getApplicationDetails: (applicationId) => api.get(`/applications/${applicationId}`),
  updateStatus: (applicationId, status, notes) =>
    api.patch(`/applications/${applicationId}/status`, null, {
      params: { status_update: status, notes },
    }),
};

export const newsAPI = {
  getTechIndiaNews: (params) => api.get('/news/tech-india', { params }),
};

export default api;

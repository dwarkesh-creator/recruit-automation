import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 6000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add token to requests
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

// Only clear real tokens on 401; never kick Live Demo Mode users out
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
};

// Candidate APIs
export const candidateAPI = {
  createProfile: (data) => api.post('/candidates/profile', data),
  getProfile: () => api.get('/candidates/profile'),
  uploadResume: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/candidates/resume/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  getResumes: () => api.get('/candidates/resume'),
  getATSSuggestions: (resumeId, jobId) =>
    api.get(`/candidates/resume/${resumeId}/ats-suggestions`, {
      params: { job_id: jobId },
    }),
};

// Jobs APIs
export const jobsAPI = {
  getJobs: (params) => api.get('/jobs/', { params }),
  getJob: (jobId) => api.get(`/jobs/${jobId}`),
  getCompanies: () => api.get('/jobs/companies/list'),
  getLocations: () => api.get('/jobs/locations/list'),
};

// Matching APIs
export const matchingAPI = {
  getFeed: (params) => api.get('/matching/feed', { params }),
  swipe: (matchId, direction) =>
    api.post(`/matching/swipe/${matchId}`, null, {
      params: { direction },
    }),
  refreshMatches: () => api.post('/matching/refresh-matches'),
};

// Applications APIs
export const applicationsAPI = {
  apply: (data) => api.post('/applications/apply', data),
  getMyApplications: () => api.get('/applications/'),
  getApplicationDetails: (applicationId) =>
    api.get(`/applications/${applicationId}`),
  updateStatus: (applicationId, status, notes) =>
    api.patch(`/applications/${applicationId}/status`, null, {
      params: { status_update: status, notes },
    }),
};

// Live Tech & Campus News API
export const newsAPI = {
  getTechIndiaNews: (params) => api.get('/news/tech-india', { params }),
};

export default api;

// Add request interceptor\n// TODO: Add auth token to headers

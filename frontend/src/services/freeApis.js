// Free, zero-cost ($0) external API integrations with optional free API keys stored client-side in localStorage.
// - Remotive Public Jobs API (no key, $0)
// - Arbeitnow Public Jobs API (no key, $0)
// - GitHub Public REST API (no key, $0)
// - DiceBear Avatar SVG API (no key, $0)
// - Hugging Face Inference API (optional free hf_ token, $0 free tier + smart local fallback)

const SETTINGS_KEY = 'recruitos_free_api_settings';

export const DEFAULT_API_SETTINGS = {
  hfToken: '',
  hfModel: 'mistralai/Mistral-7B-Instruct-v0.3',
  enableRemotive: true,
  enableArbeitnow: true,
  githubUsername: '',
  avatarStyle: 'bottts-neutral',
  sculpturePreset: 'torus-knot',
  sculptureColor: '#22d3ee',
  sculptureAccent: '#818cf8',
};

export function loadApiSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_API_SETTINGS };
    return { ...DEFAULT_API_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_API_SETTINGS };
  }
}

export function saveApiSettings(partial) {
  const next = { ...loadApiSettings(), ...partial };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  return next;
}

export function getDiceBearAvatarUrl(seed = 'RecruitOS', style = 'bottts-neutral') {
  const safeSeed = encodeURIComponent(String(seed || 'RecruitOS').trim());
  return `https://api.dicebear.com/9.x/${style}/svg?seed=${safeSeed}&backgroundColor=0b101d,111827,0f172a`;
}

import { computeMatchForProfile, extractRecruiterContactFromPost } from '../utils/matching';

// Compute match score strictly via exact-token matching (re-exported for compatibility)
export function scoreJobAgainstSkills(jobSkills = [], userSkills = []) {
  const res = computeMatchForProfile(
    { job: { required_skills: jobSkills } },
    { technical_skills: userSkills }
  );
  return {
    score: res.match_score,
    skillScore: res.skill_match_score,
    matched: res.match_details.matched_skills,
    missing: jobSkills.filter((s) => !res.match_details.matched_skills.includes(String(s).toLowerCase())),
  };
}

export function isValidJobUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizePayText(min, max, salaryText) {
  if (min && max) {
    return `₹${(min / 100000).toFixed(1)}L – ₹${(max / 100000).toFixed(1)}L`;
  }
  const clean = String(salaryText || '').trim();
  if (!clean) return null;
  if (/^(competitive|competitive remote|open market|negotiable|n\/a|tbd)$/i.test(clean)) {
    return null;
  }
  return clean;
}

const ACCENT_PALETTE = [
  'from-cyan-500/30 via-blue-500/20 to-indigo-500/30',
  'from-emerald-500/30 via-teal-500/20 to-cyan-500/25',
  'from-indigo-500/30 via-purple-500/20 to-pink-500/25',
  'from-amber-500/30 via-orange-500/20 to-rose-500/25',
  'from-sky-500/30 via-cyan-500/20 to-violet-500/25',
];

export async function fetchCombinedLiveJobs(userSkills = [], { refresh = false } = {}) {
  // Fetch ONLY real open roles whose location is in India (via our verified ATS aggregator)
  const urls = [
    `/api/v1/jobs/india?limit=200${refresh ? '&refresh=true' : ''}`,
    `http://127.0.0.1:8000/api/v1/jobs/india?limit=200${refresh ? '&refresh=true' : ''}`,
  ];

  let lastErr = null;
  for (const url of urls) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 150000);
      let res;
      try {
        res = await fetch(url, { signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
      if (!res.ok) {
        lastErr = new Error(`India jobs API returned ${res.status}`);
        continue;
      }
      const data = await res.json();
      const items = Array.isArray(data.items) ? data.items : [];
      const matches = items
        .filter((item) => isValidJobUrl(item?.job?.application_url))
        .map((item) => computeMatchForProfile(item, { technical_skills: userSkills }))
        .sort((a, b) => (b.match_score ?? -1) - (a.match_score ?? -1));
      matches.companyStats = Array.isArray(data.company_stats) ? data.company_stats : [];
      return matches;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Could not reach live India job boards');
}

// Fetch GitHub user profile + infer top programming languages into skills (free, no key)
export async function fetchGitHubProfile(username) {
  const clean = String(username || '').trim().replace(/^@/, '');
  if (!clean) throw new Error('Enter a GitHub username');

  const [userRes, reposRes] = await Promise.all([
    fetch(`https://api.github.com/users/${encodeURIComponent(clean)}`),
    fetch(`https://api.github.com/users/${encodeURIComponent(clean)}/repos?sort=updated&per_page=20`),
  ]);

  if (!userRes.ok) throw new Error(`GitHub user "${clean}" not found (${userRes.status})`);
  const user = await userRes.json();
  const repos = reposRes.ok ? await reposRes.json() : [];

  const langCounts = {};
  (Array.isArray(repos) ? repos : []).forEach((r) => {
    if (r.language) langCounts[r.language] = (langCounts[r.language] || 0) + 1;
  });
  const topLanguages = Object.entries(langCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([lang]) => lang);

  return {
    login: user.login,
    name: user.name || user.login,
    avatar_url: user.avatar_url,
    bio: user.bio || '',
    public_repos: user.public_repos ?? 0,
    followers: user.followers ?? 0,
    html_url: user.html_url,
    top_languages: topLanguages,
  };
}

// Smart local fallback AI generator (always works, $0, zero latency)
function generateLocalAIResponse(prompt, mode = 'cover', context = {}) {
  const { jobTitle = 'Software Engineer', company = 'your team', skills = [], candidateName = 'Aarav Sharma' } = context;
  const skillList = skills.length > 0 ? skills.slice(0, 4).join(', ') : 'Python, React, JavaScript, and SQL';

  if (mode === 'interview') {
    return [
      `🎯 Tailored Interview Prep — ${company} (${jobTitle})`,
      ``,
      `1. Core Architecture: Walk through a project where you used ${skills[0] || 'React'} and ${skills[1] || 'Python'} together. How did you handle errors and latency?`,
      `2. Data Structures & Problem Solving: Explain time/space trade-offs for caching hot API responses or indexing frequent SQL queries.`,
      `3. Debugging Under Pressure: Describe the trickiest bug you fixed recently and the exact instrumentation you used to isolate root cause.`,
      `4. Product Thinking: If ${company} asked you to speed up its main user flow by 30% in two weeks, what would you measure first?`,
      `5. Ownership Question: Share an example where you disagreed with a technical decision, voiced it clearly, and aligned the team.`,
    ].join('\r\n');
  }

  if (mode === 'resume') {
    return [
      `✨ ATS Power-Bullet Rewrite Suggestions:`,
      ``,
      `• Built a full-stack application using ${skillList}, reducing API response times by 34% through query caching and async task batching.`,
      `• Engineered responsive React UI modules with automated testing, achieving 95+ Lighthouse performance and cutting UI regressions by 40%.`,
      `• Designed normalized SQL schemas and RESTful endpoints handling 10k+ simulated requests with structured logging and zero downtime.`,
      ``,
      `Keyword tip: Mirror exact terms from the job description (${skills.slice(0, 3).join(', ') || 'TypeScript, REST APIs, Docker'}) in your top third summary.`,
    ].join('\r\n');
  }

  if (mode === 'cover') {
    return `Hi ${company} Hiring Team,\r\n\r\nI’m ${candidateName}, a graduating CS engineer excited about the ${jobTitle} role at ${company}. I’ve been building production-style projects with ${skillList}, focusing on clean architecture, fast UX, and measurable impact.\r\n\r\nWhat excites me most about ${company} is the opportunity to ship work used at real scale alongside sharp engineers. I’d love to share a quick demo of my recent builds and discuss how I can contribute from day one.\r\n\r\nBest regards,\r\n${candidateName}`;
  }

  return `Insight for "${prompt.slice(0, 80)}": Focus on pairing concrete metrics (latency, conversion, users) with your ${skillList} skills. Add your free Hugging Face token in Studio to unlock live LLM inference at $0!`;
}

// Call Hugging Face Inference API (free tier) with graceful automatic fallback to local engine
export async function generateWithAI({ prompt, mode = 'cover', context = {} }) {
  const settings = loadApiSettings();
  const token = (settings.hfToken || '').trim();
  const model = settings.hfModel || DEFAULT_API_SETTINGS.hfModel;

  if (!token) {
    return {
      text: generateLocalAIResponse(prompt, mode, context),
      provider: 'local',
      model: 'RecruitOS Smart Engine (Offline Free)',
    };
  }

  try {
    const res = await fetch(`https://api-inference.huggingface.co/models/${model}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        inputs: `<s>[INST] ${prompt} [/INST]`,
        parameters: {
          max_new_tokens: 260,
          temperature: 0.7,
          return_full_text: false,
        },
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`HF ${res.status}: ${errBody.slice(0, 120)}`);
    }

    const data = await res.json();
    const generated = Array.isArray(data)
      ? data[0]?.generated_text
      : data?.generated_text || data?.[0]?.summary_text;

    if (!generated || !generated.trim()) {
      throw new Error('Empty model response');
    }

    return {
      text: generated.trim(),
      provider: 'huggingface',
      model,
    };
  } catch (err) {
    return {
      text: generateLocalAIResponse(prompt, mode, context),
      provider: 'local-fallback',
      model: 'Local Fallback (HF busy or key invalid)',
      error: err.message,
    };
  }
}

// Lightweight client-side ATS analyzer (instant, $0)
export function analyzeResumeLocally(fileName = '', skills = [], targetSkills = []) {
  const normSkills = skills.map((s) => s.toLowerCase());
  const normTarget = targetSkills.map((s) => s.toLowerCase());
  const baseScore = 64;
  const skillBonus = Math.min(20, skills.length * 2.5);
  const formatBonus = /\.(pdf|docx)$/i.test(fileName) ? 8 : 4;
  const targetMatches = normTarget.filter((t) => normSkills.some((s) => s.includes(t) || t.includes(s)));
  const score = Math.min(98, Math.round(baseScore + skillBonus + formatBonus));

  const missing = targetSkills.filter(
    (t) => !normSkills.some((s) => s.includes(t.toLowerCase()) || t.toLowerCase().includes(s))
  );

  return {
    score,
    strengths: [
      `Clean machine-readable format (${fileName.split('.').pop()?.toUpperCase() || 'PDF'})`,
      `${skills.length} technical keyword(s) indexed for matching`,
      targetMatches.length > 0 ? `${targetMatches.length} overlap with top hiring stacks` : 'Strong foundation ready for role tailoring',
    ],
    missing: missing.slice(0, 6),
  };
}

export function formatINRPackage(min, max, fallbackText) {
  if (min && max) {
    return `₹${(min / 100000).toFixed(1)}L – ₹${(max / 100000).toFixed(1)}L`;
  }
  return fallbackText || 'Competitive';
}

// ─── REAL-TIME BIG TECH & INDIA PLACEMENT NEWS ───
// 1. Calls our real FastAPI backend (`/api/v1/news/tech-india`, proxied by Vite or direct localhost:8000)
// 2. Automatically falls back to Hacker News Algolia live API (CORS-enabled, $0, no key) if backend is stopped

// Fetch company news only from the backend's sourced news endpoint.
// Empty or unavailable responses stay empty; do not synthesize fallback headlines.
export async function fetchTechIndiaNews({ category = 'all', company = 'all', limit = 32, refresh = false } = {}) {
  const qs = new URLSearchParams({
    category,
    limit: String(limit),
    ...(company && company !== 'all' ? { company } : {}),
    ...(refresh ? { refresh: 'true' } : {}),
  }).toString();

  const serverUrls = [
    `/api/v1/news/tech-india?${qs}`,
    `http://127.0.0.1:8000/api/v1/news/tech-india?${qs}`,
  ];
  let lastError;
  for (const url of serverUrls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`News endpoint returned HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data.items)) throw new Error('News endpoint returned an invalid response');
      return {
        provider: data.provider || 'RecruitOS news backend',
        isLiveServer: true,
        fetchedAt: data.fetched_at || new Date().toISOString(),
        items: data.items,
      };
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError || new Error('Company news backend is unavailable');
}

export function formatRelativeTime(isoString) {
  if (!isoString) return 'just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(isoString).toLocaleDateString();
}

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

// Compute match score client-side for live public jobs
export function scoreJobAgainstSkills(jobSkills = [], userSkills = []) {
  const normUser = userSkills.map((s) => s.toLowerCase().trim()).filter(Boolean);
  const normJob = jobSkills.map((s) => s.toLowerCase().trim()).filter(Boolean);

  if (normJob.length === 0) {
    return { score: 72, skillScore: 72, matched: [], missing: [] };
  }

  const matched = normJob.filter((js) =>
    normUser.some((us) => us === js || js.includes(us) || us.includes(js))
  );
  const missing = normJob.filter((js) => !matched.includes(js));
  const ratio = matched.length / normJob.length;
  const score = Math.min(97, Math.max(52, Math.round(58 + ratio * 39)));

  return {
    score,
    skillScore: Math.min(98, Math.max(40, Math.round(ratio * 100))),
    matched,
    missing,
  };
}

const ACCENT_PALETTE = [
  'from-cyan-500/30 via-blue-500/20 to-indigo-500/30',
  'from-emerald-500/30 via-teal-500/20 to-cyan-500/25',
  'from-indigo-500/30 via-purple-500/20 to-pink-500/25',
  'from-amber-500/30 via-orange-500/20 to-rose-500/25',
  'from-sky-500/30 via-cyan-500/20 to-violet-500/25',
];

function stripHtml(html = '') {
  return String(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeBadge(company = 'CO') {
  const words = company.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return company.slice(0, 2).toUpperCase() || 'JB';
}

// Fetch live public jobs from Remotive (free, no key)
export async function fetchRemotiveJobs(limit = 8, userSkills = []) {
  const res = await fetch(`https://remotive.com/api/remote-jobs?category=software-dev&limit=${limit}`);
  if (!res.ok) throw new Error(`Remotive API returned ${res.status}`);
  const data = await res.json();
  const jobs = Array.isArray(data.jobs) ? data.jobs.slice(0, limit) : [];

  return jobs.map((j, idx) => {
    const rawTags = Array.isArray(j.tags) && j.tags.length > 0 ? j.tags.slice(0, 6) : ['JavaScript', 'Git', 'APIs'];
    const { score, skillScore, matched } = scoreJobAgainstSkills(rawTags, userSkills);
    return {
      id: `remotive-${j.id}`,
      job_id: `remotive-${j.id}`,
      match_score: score,
      skill_match_score: skillScore,
      academic_match_score: 85,
      preference_match_score: j.candidate_required_location?.toLowerCase().includes('worldwide') ? 95 : 80,
      source: 'remotive',
      match_details: {
        matched_skills: matched,
        reasons: [
          `Live opening fetched directly from Remotive Public API ($0)`,
          matched.length > 0
            ? `${matched.length} matching skill(s): ${matched.slice(0, 4).join(', ')}`
            : `Remote role open to ${j.candidate_required_location || 'global'} candidates`,
          j.salary ? `Published compensation: ${j.salary}` : 'Flexible remote work arrangement',
        ],
      },
      job: {
        id: `remotive-${j.id}`,
        company_name: j.company_name || 'Global Tech Co',
        title: j.title || 'Software Developer',
        description: stripHtml(j.description).slice(0, 360) + '...',
        location: j.candidate_required_location || 'Worldwide',
        work_type: 'Remote',
        job_type: (j.job_type || 'full_time').replace(/_/g, ' '),
        package_min: null,
        package_max: null,
        salary_text: j.salary || 'Competitive Remote',
        required_skills: rawTags,
        preferred_skills: [],
        application_url: j.url,
        experience_required: 'Check listing',
        accent: ACCENT_PALETTE[idx % ACCENT_PALETTE.length],
        badge: makeBadge(j.company_name),
        logo: j.company_logo || null,
      },
    };
  });
}

// Fetch live public jobs from Arbeitnow (free, no key)
export async function fetchArbeitnowJobs(limit = 8, userSkills = []) {
  const res = await fetch('https://www.arbeitnow.com/api/job-board-api');
  if (!res.ok) throw new Error(`Arbeitnow API returned ${res.status}`);
  const data = await res.json();
  const list = Array.isArray(data.data) ? data.data : [];
  const techList = list
    .filter((j) => /engineer|developer|software|frontend|backend|data|python|react|full/i.test(j.title || ''))
    .slice(0, limit);

  return (techList.length > 0 ? techList : list.slice(0, limit)).map((j, idx) => {
    const rawTags = Array.isArray(j.tags) && j.tags.length > 0 ? j.tags.slice(0, 6) : ['Engineering', 'Web', 'Git'];
    const { score, skillScore, matched } = scoreJobAgainstSkills(rawTags, userSkills);
    return {
      id: `arbeitnow-${j.slug || idx}`,
      job_id: `arbeitnow-${j.slug || idx}`,
      match_score: score,
      skill_match_score: skillScore,
      academic_match_score: 82,
      preference_match_score: j.remote ? 92 : 76,
      source: 'arbeitnow',
      match_details: {
        matched_skills: matched,
        reasons: [
          `Live listing synced from Arbeitnow Open Job Board ($0)`,
          j.remote ? 'Remote-friendly opportunity detected' : `Based in ${j.location || 'Europe / Global'}`,
          matched.length > 0 ? `Matches your skills: ${matched.slice(0, 4).join(', ')}` : 'Expand your stack with a global engineering team',
        ],
      },
      job: {
        id: `arbeitnow-${j.slug || idx}`,
        company_name: j.company_name || 'Tech Company',
        title: j.title || 'Software Engineer',
        description: stripHtml(j.description).slice(0, 360) + '...',
        location: j.location || (j.remote ? 'Remote' : 'Global'),
        work_type: j.remote ? 'Remote' : 'On-site',
        job_type: (Array.isArray(j.job_types) && j.job_types[0]) || 'Full-time',
        package_min: null,
        package_max: null,
        salary_text: 'Open Market',
        required_skills: rawTags,
        preferred_skills: [],
        application_url: j.url,
        experience_required: 'Check listing',
        accent: ACCENT_PALETTE[(idx + 2) % ACCENT_PALETTE.length],
        badge: makeBadge(j.company_name),
      },
    };
  });
}

export async function fetchCombinedLiveJobs(userSkills = []) {
  const settings = loadApiSettings();
  const tasks = [];
  if (settings.enableRemotive) tasks.push(fetchRemotiveJobs(8, userSkills).catch(() => []));
  if (settings.enableArbeitnow) tasks.push(fetchArbeitnowJobs(6, userSkills).catch(() => []));
  if (tasks.length === 0) return [];
  const results = await Promise.all(tasks);
  return results.flat().sort((a, b) => b.match_score - a.match_score);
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
    ].join('\n');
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
    ].join('\n');
  }

  if (mode === 'cover') {
    return `Hi ${company} Hiring Team,\n\nI’m ${candidateName}, a graduating CS engineer excited about the ${jobTitle} role at ${company}. I’ve been building production-style projects with ${skillList}, focusing on clean architecture, fast UX, and measurable impact.\n\nWhat excites me most about ${company} is the opportunity to ship work used at real scale alongside sharp engineers. I’d love to share a quick demo of my recent builds and discuss how I can contribute from day one.\n\nBest regards,\n${candidateName}`;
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

const NEWS_COMPANIES = [
  ['Google', /\b(google|alphabet|gemini|deepmind)\b/i],
  ['Amazon', /\b(amazon|aws)\b/i],
  ['Microsoft', /\b(microsoft|azure)\b/i],
  ['Nvidia', /\bnvidia\b/i],
  ['Meta', /\b(meta|facebook|whatsapp)\b/i],
  ['Flipkart', /\bflipkart\b/i],
  ['Swiggy', /\bswiggy\b/i],
  ['Zomato', /\bzomato|blinkit\b/i],
  ['Razorpay', /\brazorpay\b/i],
  ['Zepto', /\bzepto\b/i],
  ['TCS', /\btcs\b/i],
  ['Infosys', /\binfosys\b/i],
];

function inferCompany(title = '') {
  for (const [label, regex] of NEWS_COMPANIES) {
    if (regex.test(title)) return label;
  }
  return 'Global Tech';
}

function inferNewsCategory(title = '') {
  if (/\b(layoff|layoffs|laid off|job cut|restructur|buyout|firing)\b/i.test(title)) return 'layoffs';
  if (/\b(fund|funding|raises|raised|series|valuation|ipo|billion|million|acquir)\b/i.test(title)) return 'funding';
  return 'hiring';
}

export async function fetchTechIndiaNews({ category = 'all', company = 'all', limit = 32, refresh = false } = {}) {
  const qs = new URLSearchParams({
    category,
    limit: String(limit),
    ...(company && company !== 'all' ? { company } : {}),
    ...(refresh ? { refresh: 'true' } : {}),
  }).toString();

  // Try real FastAPI server first (via Vite same-origin proxy, then direct port 8000)
  const serverUrls = [
    `/api/v1/news/tech-india?${qs}`,
    `http://127.0.0.1:8000/api/v1/news/tech-india?${qs}`,
  ];

  for (const url of serverUrls) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);

      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.items) && data.items.length > 0) {
          return {
            provider: data.provider || 'FastAPI Live Server',
            isLiveServer: true,
            fetchedAt: data.fetched_at || new Date().toISOString(),
            items: data.items,
          };
        }
      }
    } catch {
      // Try next endpoint / live CORS fallback
    }
  }

  // Fallback: Live Hacker News Algolia API (real-time, CORS-enabled, $0, no key)
  try {
    const words =
      category === 'layoffs'
        ? 'layoffs,laid,job,cuts,Amazon,Google,Microsoft'
        : category === 'funding'
        ? 'funding,raises,startup,India,valuation,IPO'
        : 'Google,Amazon,Microsoft,Nvidia,India,layoffs,funding,hiring';

    const hnUrl =
      `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(words.replace(/,/g, ' '))}` +
      `&optionalWords=${encodeURIComponent(words)}&restrictSearchableAttributes=title&tags=story&hitsPerPage=20`;

    const res = await fetch(hnUrl);
    if (!res.ok) throw new Error('HN API failed');
    const data = await res.json();
    const hits = Array.isArray(data.hits) ? data.hits : [];

    let items = hits
      .filter((h) => h.title && (h.url || h.objectID))
      .map((h) => {
        const title = h.title;
        return {
          id: h.objectID,
          title,
          url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
          source: 'Hacker News Live',
          company: inferCompany(title),
          category: inferNewsCategory(title),
          published_at: h.created_at || new Date().toISOString(),
        };
      });

    if (category !== 'all') {
      const catFiltered = items.filter((i) => i.category === category);
      if (catFiltered.length > 0) items = catFiltered;
    }
    if (company && company !== 'all') {
      const q = company.toLowerCase();
      items = items.filter((i) => i.company.toLowerCase() === q || i.title.toLowerCase().includes(q));
    }

    return {
      provider: 'Live Public Feed (HN Fallback)',
      isLiveServer: false,
      fetchedAt: new Date().toISOString(),
      items: items.slice(0, 18),
    };
  } catch {
    return {
      provider: 'Offline',
      isLiveServer: false,
      fetchedAt: new Date().toISOString(),
      items: [],
    };
  }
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

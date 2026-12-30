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
export async function fetchRemotiveJobs(limit = 16, userSkills = []) {
  const res = await fetch(`https://remotive.com/api/remote-jobs?category=software-dev&limit=${limit}`);
  if (!res.ok) throw new Error(`Remotive API returned ${res.status}`);
  const data = await res.json();
  const jobs = Array.isArray(data.jobs) ? data.jobs : [];

  return jobs
    .filter((j) => isValidJobUrl(j.url))
    .slice(0, limit)
    .map((j, idx) => {
      const rawTags = Array.isArray(j.tags)
        ? j.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
        : [];
      const fullText = stripHtml(j.description).slice(0, 12000);
      const pay = normalizePayText(null, null, j.salary);
      const baseItem = {
        id: `remotive-${j.id}`,
        job_id: `remotive-${j.id}`,
        source: 'remotive',
        job: {
          id: `remotive-${j.id}`,
          company_name: j.company_name || 'Unknown Company',
          title: j.title || 'Software Developer',
          description: fullText.slice(0, 360) + (fullText.length > 360 ? '...' : ''),
          full_description: fullText,
          location: j.candidate_required_location || 'Remote',
          work_type: 'Remote',
          job_type: (j.job_type || 'full_time').replace(/_/g, ' '),
          package_min: null,
          package_max: null,
          salary_text: pay,
          required_skills: rawTags,
          preferred_skills: [],
          application_url: j.url.trim(),
          recruiter_contact: extractRecruiterContactFromPost(fullText, null),
          experience_required: null,
          accent: ACCENT_PALETTE[idx % ACCENT_PALETTE.length],
          badge: makeBadge(j.company_name || 'CO'),
          logo: j.company_logo || null,
        },
      };
      return computeMatchForProfile(baseItem, { technical_skills: userSkills });
    });
}

// Fetch live public jobs from Arbeitnow (free, no key)
export async function fetchArbeitnowJobs(limit = 16, userSkills = []) {
  const res = await fetch('https://www.arbeitnow.com/api/job-board-api');
  if (!res.ok) throw new Error(`Arbeitnow API returned ${res.status}`);
  const data = await res.json();
  const list = Array.isArray(data.data) ? data.data : [];
  const techList = list
    .filter((j) => isValidJobUrl(j.url))
    .filter((j) => /engineer|developer|software|frontend|backend|data|python|react|full/i.test(j.title || ''))
    .slice(0, limit);

  return (techList.length > 0 ? techList : list.filter((j) => isValidJobUrl(j.url)).slice(0, limit)).map((j, idx) => {
    const rawTags = Array.isArray(j.tags)
      ? j.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
      : [];
    const fullText = stripHtml(j.description).slice(0, 12000);
    const baseItem = {
      id: `arbeitnow-${j.slug || idx}`,
      job_id: `arbeitnow-${j.slug || idx}`,
      source: 'arbeitnow',
      job: {
        id: `arbeitnow-${j.slug || idx}`,
        company_name: j.company_name || 'Unknown Company',
        title: j.title || 'Software Engineer',
        description: fullText.slice(0, 360) + (fullText.length > 360 ? '...' : ''),
        full_description: fullText,
        location: j.location || (j.remote ? 'Remote' : 'Check listing'),
        work_type: j.remote ? 'Remote' : 'On-site',
        job_type: (Array.isArray(j.job_types) && j.job_types[0]) || 'Full-time',
        package_min: null,
        package_max: null,
        salary_text: null,
        required_skills: rawTags,
        preferred_skills: [],
        application_url: j.url.trim(),
        recruiter_contact: extractRecruiterContactFromPost(fullText, null),
        experience_required: null,
        accent: ACCENT_PALETTE[(idx + 2) % ACCENT_PALETTE.length],
        badge: makeBadge(j.company_name || 'CO'),
      },
    };
    return computeMatchForProfile(baseItem, { technical_skills: userSkills });
  });
}

export async function fetchCombinedLiveJobs(userSkills = []) {
  // Fetch ONLY real open roles whose location is in India (via our verified ATS aggregator)
  const urls = [
    '/api/v1/jobs/india?limit=80',
    'http://127.0.0.1:8000/api/v1/jobs/india?limit=80',
  ];

  let lastErr = null;
  for (const url of urls) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) {
        lastErr = new Error(`India jobs API returned ${res.status}`);
        continue;
      }
      const data = await res.json();
      const items = Array.isArray(data.items) ? data.items : [];
      return items
        .filter((item) => isValidJobUrl(item?.job?.application_url))
        .map((item) => computeMatchForProfile(item, { technical_skills: userSkills }))
        .sort((a, b) => (b.match_score ?? -1) - (a.match_score ?? -1));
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
  ['Qualcomm', /\bqualcomm\b/i],
  ['Intel', /\bintel\b/i],
  ['Apple', /\bapple\b/i],
  ['Meta', /\b(meta|facebook|whatsapp)\b/i],
  ['Flipkart', /\bflipkart\b/i],
  ['Swiggy', /\bswiggy\b/i],
  ['Zomato', /\b(zomato|blinkit)\b/i],
  ['Razorpay', /\brazorpay\b/i],
  ['Zepto', /\bzepto\b/i],
  ['PhonePe', /\bphonepe\b/i],
  ['Paytm', /\bpaytm\b/i],
  ['Meesho', /\bmeesho\b/i],
  ['CRED', /\bcred\b/i],
  ['Atlassian', /\batlassian\b/i],
  ['Uber', /\buber\b/i],
  ['TCS', /\b(tcs|tata consultancy)\b/i],
  ['Infosys', /\binfosys\b/i],
  ['Wipro', /\bwipro\b/i],
  ['HCLTech', /\b(hcltech|hcl)\b/i],
  ['Cognizant', /\bcognizant\b/i],
  ['Accenture', /\baccenture\b/i],
  ['Oracle', /\boracle\b/i],
  ['IBM', /\bibm\b/i],
  ['OpenAI', /\bopenai\b/i],
  ['Anthropic', /\banthropic\b/i],
];

const NON_OPPORTUNITY_RE = /\b(rice\s*cake|mochi|recipe|restaurant|cricket|movie|bollywood|horoscope|weather|pink\s*slip|shutdown|scare|fear|lawsuit|outage|bug|hack|malpractice|cancels|cancelled)\b/i;

function inferCompany(title = '') {
  for (const [label, regex] of NEWS_COMPANIES) {
    if (regex.test(title)) return label;
  }
  const match = title.match(/^([A-Z][a-zA-Z0-9&.\-]{2,})(?:\s+([A-Z][a-zA-Z0-9&.\-]{2,}))?\s+(?:raises|raised|bags|secures|hires|is\s+hiring|to\s+hire|announces\s+series)\b/);
  if (match && !/^(how|why|what|show|ask|tell|launch|new|india|global|tech|startup|ai|the)$/i.test(match[1])) {
    return match[2] && !/^(raises|hires|tech|startup|series)$/i.test(match[2]) ? `${match[1]} ${match[2]}` : match[1];
  }
  return null;
}

function inferNewsCategory(title = '') {
  if (/\b(layoff|layoffs|laid off|job cut|job cuts|restructur|buyout|firing|workforce reduction)\b/i.test(title)) return 'layoffs';
  if (/\b(raises|raised|secures|bags|funding round|series\s+[a-f]|seed round|pre-seed|valuation|ipo\s+filing|invests\s+\$|crore\s+round)\b/i.test(title)) return 'funding';
  if (/\b(hiring|hires|is hiring|to hire|freshers|campus placement|job openings?|internships?|recruiting|sde\s*1|software engineer roles?)\b/i.test(title)) return 'hiring';
  return null;
}

// Fetch news from free RSS-to-JSON feed aggregators (no API key needed, CORS-enabled)
async function fetchFromRSSFeeds(category, limit) {
  const feeds = {
    tech: [
      'https://hnrss.org/newest?q=startup+india+OR+tech+hiring+OR+series+funding&count=50',
      'https://hnrss.org/newest?q=google+OR+amazon+OR+flipkart+OR+microsoft&count=50',
    ],
    funding: [
      'https://hnrss.org/newest?q=raises+OR+funding+OR+series+A+OR+series+B&count=50',
    ],
    hiring: [
      'https://hnrss.org/jobs?count=50',
    ],
  };

  const urls = category === 'funding' ? feeds.funding : category === 'hiring' ? feeds.hiring : feeds.tech;

  for (const url of urls) {
    try {
      const res = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(url)}`);
      if (!res.ok) continue;
      const data = await res.json();
      if (data.status === 'ok' && Array.isArray(data.items)) {
        return data.items
          .filter((item) => item.title && item.link)
          .slice(0, limit)
          .map((item) => ({
            id: `rss-${item.guid || item.link}`,
            title: item.title,
            short_label: inferNewsCategory(item.title) === 'funding' ? 'Funding Round' : 'Tech News',
            url: item.link,
            source: 'RSS Feed',
            company: inferCompany(item.title) || 'Tech Industry',
            category: inferNewsCategory(item.title) || 'general',
            published_at: item.pubDate || new Date().toISOString(),
          }));
      }
    } catch (err) {
      console.log('RSS feed failed:', err);
      continue;
    }
  }
  return null;
}

// Fetch from Dev.to public API (completely free, no key, CORS-enabled)
async function fetchFromDevTo(limit) {
  try {
    const res = await fetch('https://dev.to/api/articles?tag=jobs&tag=career&top=7', {
      headers: { 'Accept': 'application/json' }
    });
    if (!res.ok) return null;
    const articles = await res.json();
    
    return articles
      .filter(a => a.title && a.url)
      .slice(0, limit)
      .map(a => ({
        id: `devto-${a.id}`,
        title: a.title,
        short_label: 'Developer Jobs',
        url: a.url,
        source: 'Dev.to Community',
        company: inferCompany(a.title) || 'Tech Community',
        category: 'hiring',
        published_at: a.published_at || new Date().toISOString(),
      }));
  } catch (err) {
    console.log('Dev.to API failed:', err);
    return null;
  }
}

// Fetch from Reddit JSON API (public, no auth needed for public posts)
async function fetchFromReddit(category, limit) {
  const subreddits = category === 'hiring' 
    ? ['forhire', 'cscareerquestions']
    : ['startups', 'technology', 'india'];
  
  for (const sub of subreddits) {
    try {
      const res = await fetch(`https://www.reddit.com/r/${sub}/new.json?limit=50`, {
        headers: { 'User-Agent': 'RecruitOS/1.0' }
      });
      if (!res.ok) continue;
      const data = await res.json();
      const posts = data?.data?.children || [];
      
      const filtered = posts
        .filter(p => {
          const title = p.data?.title || '';
          if (category === 'hiring') return /\b(hiring|job|position|role|looking for|frontend|backend|engineer)\b/i.test(title);
          if (category === 'funding') return /\b(raises|funding|series|investment)\b/i.test(title);
          return /\b(startup|tech|google|amazon|microsoft|india)\b/i.test(title);
        })
        .slice(0, limit)
        .map(p => ({
          id: `reddit-${p.data.id}`,
          title: p.data.title,
          short_label: category === 'hiring' ? 'Job Opening' : 'Tech Discussion',
          url: `https://reddit.com${p.data.permalink}`,
          source: `r/${sub}`,
          company: inferCompany(p.data.title) || 'Community Post',
          category: category || 'general',
          published_at: new Date(p.data.created_utc * 1000).toISOString(),
        }));
      
      if (filtered.length > 0) return filtered;
    } catch (err) {
      console.log(`Reddit ${sub} failed:`, err);
      continue;
    }
  }
  return null;
}

// Fetch from GitHub Jobs API alternative (using GitHub search)
async function fetchFromGitHubJobs(limit) {
  try {
    const query = 'hiring software engineer india in:readme';
    const res = await fetch(`https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=updated&per_page=${limit}`);
    if (!res.ok) return null;
    const data = await res.json();
    
    return (data.items || [])
      .filter(repo => repo.full_name && repo.html_url)
      .slice(0, limit)
      .map(repo => ({
        id: `gh-${repo.id}`,
        title: `${repo.owner?.login || 'Company'} is hiring - Check ${repo.name}`,
        short_label: 'GitHub Job Post',
        url: repo.html_url,
        source: 'GitHub Search',
        company: repo.owner?.login || 'Tech Company',
        category: 'hiring',
        published_at: repo.updated_at || new Date().toISOString(),
      }));
  } catch (err) {
    console.log('GitHub jobs failed:', err);
    return null;
  }
}

export async function fetchTechIndiaNews({ category = 'all', company = 'all', limit = 32, refresh = false } = {}) {
  const qs = new URLSearchParams({
    category,
    limit: String(limit),
    ...(company && company !== 'all' ? { company } : {}),
    ...(refresh ? { refresh: 'true' } : {}),
  }).toString();

  // Try backend first (if running)
  const serverUrls = [
    `/api/v1/news/tech-india?${qs}`,
    `http://127.0.0.1:8000/api/v1/news/tech-india?${qs}`,
  ];

  for (const url of serverUrls) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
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
      // Backend not available, continue to free APIs
    }
  }

  // Try multiple free news sources in parallel
  console.log('Backend not available, fetching from free APIs...');
  
  const fetchPromises = [
    fetchFromDevTo(limit).catch(() => null),
    fetchFromReddit(category, limit).catch(() => null),
    category === 'hiring' ? fetchFromGitHubJobs(limit).catch(() => null) : null,
    fetchFromRSSFeeds(category, limit).catch(() => null),
  ].filter(Boolean);

  const results = await Promise.all(fetchPromises);
  const validResults = results.filter(r => r && r.length > 0);

  // If we got results from free APIs, combine and return
  if (validResults.length > 0) {
    const combined = validResults.flat();
    const seen = new Set();
    const unique = combined.filter(item => {
      const key = item.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    return {
      provider: 'Multiple Free APIs',
      isLiveServer: false,
      fetchedAt: new Date().toISOString(),
      items: unique.slice(0, limit),
    };
  }

  // Final fallback: Hacker News Algolia (most reliable) - ALWAYS fetch more items
  try {
    console.log('Fetching from Hacker News Algolia...');
    const query =
      category === 'layoffs'
        ? 'layoffs job cuts tech'
        : category === 'funding'
        ? 'raises Series A B C seed funding startup'
        : category === 'hiring'
        ? 'hiring engineers jobs software developer'
        : 'startup tech google amazon microsoft flipkart hiring funding';

    const hnUrl =
      `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(query)}` +
      `&restrictSearchableAttributes=title&tags=story&hitsPerPage=80`;

    const res = await fetch(hnUrl);
    if (!res.ok) throw new Error('HN API failed');
    const data = await res.json();
    const hits = Array.isArray(data.hits) ? data.hits : [];
    console.log(`Hacker News returned ${hits.length} items`);
    const seen = new Set();

    let items = hits
      .filter((h) => h.title && (h.url || h.objectID))
      .map((h) => {
        const title = h.title.trim();
        if (NON_OPPORTUNITY_RE.test(title)) return null;
        const cat = inferNewsCategory(title);
        const co = inferCompany(title);
        // Allow items without company/category - we'll show them anyway
        const key = title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        if (seen.has(key)) return null;
        seen.add(key);
        return {
          id: h.objectID,
          title,
          short_label: cat === 'funding' ? 'Funding Round' : cat === 'hiring' ? 'Hiring Engineers' : 'Tech News',
          url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
          source: 'Hacker News Live',
          company: co || 'Tech Industry',
          category: cat || 'general',
          published_at: h.created_at || new Date().toISOString(),
        };
      })
      .filter(Boolean);

    if (category === 'opportunities') {
      items = items.filter((i) => i.category === 'funding' || i.category === 'hiring');
    } else if (category !== 'all') {
      items = items.filter((i) => i.category === category);
    }
    if (company && company !== 'all') {
      const q = company.toLowerCase();
      items = items.filter((i) => i.company.toLowerCase().includes(q) || i.title.toLowerCase().includes(q));
    }

    console.log(`Hacker News filtered to ${items.length} items`);

    return {
      provider: 'Live Public Feed (Verified)',
      isLiveServer: false,
      fetchedAt: new Date().toISOString(),
      items: items.slice(0, limit),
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

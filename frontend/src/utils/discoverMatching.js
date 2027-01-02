import { canonicalSkill, isSkillMatch } from './matching';

const SENIOR_TITLE = /\b(?:lead|manager|dgm|agm|gm|director|head|principal|senior|sr\.?|vice president|vp|chief)\b/i;
const SENIOR_LEVEL_TITLE = /\b(?:sde|swe|software(?: development)? engineer)\s*[- ]?(?:ii|2|iii|3|iv|4|[5-9]|[1-9]\d)\b|\bL(?:3|[4-9]|[1-9]\d)\s*(?:\+|and above)?\b|\b(?:level|grade)\s*(?:3|[4-9]|[1-9]\d)\b/i;
const EARLY_ROLE = /\b(?:intern(?:ship)?|fresher|graduate|trainee|entry[ -]?level|campus|junior|associate|apprentice|early career)\b/i;
const ARCHITECT_TITLE = /\barchitects?\b/i;
export const ROLE_CATEGORIES = ['Software', 'Data', 'AI/ML', 'Product', 'Other'];
const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5 };

function numericYears(value) {
  const clean = String(value || '').toLowerCase();
  const number = clean.match(/\d+(?:\.\d+)?/)?.[0];
  if (number) return Number(number);
  const word = clean.match(/\b(one|two|three|four|five)\b/)?.[1];
  return word ? NUMBER_WORDS[word] : null;
}

function experienceSentence(text, start, length) {
  const prefix = text.slice(0, start);
  const previousDelimiter = Math.max(prefix.lastIndexOf('.'), prefix.lastIndexOf('!'), prefix.lastIndexOf('?'), prefix.lastIndexOf(';'), prefix.lastIndexOf('\n'));
  const tail = text.slice(start + length);
  const nextDelimiter = tail.search(/[.!?;\n]/);
  const end = nextDelimiter < 0 ? text.length : start + length + nextDelimiter;
  return text.slice(previousDelimiter + 1, end);
}

export function experienceRequirement(job = {}) {
  const field = String(job.experience_required || '');
  const description = String(job.full_description || job.description || '');
  const text = `${field}\n${job.title || ''}\n${description.replace(/<[^>]*>/g, ' ')}`;
  const explicitlyNoExperience = /\b(?:no|without)\s+(?:prior\s+)?experience\s+(?:is\s+)?(?:required|necessary|needed)|\bexperience\s+(?:is\s+)?not\s+required\b/i.test(field)
    || /\b(?:no|without)\s+(?:prior\s+)?experience\s+(?:is\s+)?(?:required|necessary|needed)|\bexperience\s+(?:is\s+)?not\s+required\b/i.test(description);
  if (/\b(?:fresher|entry[ -]?level|graduate trainee|new graduate|internship?)\b/i.test(field)) {
    return { min: 0, max: 0, strictMin: false, explicit: true };
  }

  const ranges = [];
  const rangePattern = new RegExp(`(\\d+(?:\\.\\d+)?|one|two|three|four|five)\\s*(?:-|to|\\u2013|\\u2014)\\s*(\\d+(?:\\.\\d+)?|one|two|three|four|five)\\s*(?:years?|yrs?)`, 'gi');
  for (const match of text.matchAll(rangePattern)) {
    const sentence = experienceSentence(text, match.index, match[0].length);
    if (/\b(?:preferred|preferably|desirable|nice to have|a plus)\b/i.test(sentence)) continue;
    const inExperienceField = Boolean(field) && match.index < field.length;
    const around = text.slice(Math.max(0, match.index - 36), Math.min(text.length, match.index + match[0].length + 48));
    if (!inExperienceField && !/experience|work history|professional tenure/i.test(around)) continue;
    const maximum = numericYears(match[2]);
    if (maximum !== null) ranges.push({ min: numericYears(match[1]) || 0, max: maximum, strictMin: false, start: match.index, end: match.index + match[0].length });
  }

  const singles = [];
  const singlePattern = new RegExp(`(at\\s+least|minimum(?:\\s+of)?|more\\s+than|over|up\\s+to|maximum(?:\\s+of)?|no\\s+more\\s+than)?\\s*(\\d+(?:\\.\\d+)?|one|two|three|four|five)\\s*(\\+|plus)?\\s*(?:years?|yrs?)(?:\\s+of\\s+(?:relevant\\s+)?experience)?`, 'gi');
  for (const match of text.matchAll(singlePattern)) {
    if (ranges.some((range) => match.index >= range.start && match.index <= range.end)) continue;
    const sentence = experienceSentence(text, match.index, match[0].length);
    if (/\b(?:preferred|preferably|desirable|nice to have|a plus)\b/i.test(sentence)) continue;
    const inExperienceField = Boolean(field) && match.index < field.length;
    const around = text.slice(Math.max(0, match.index - 36), Math.min(text.length, match.index + match[0].length + 48));
    if (!inExperienceField && !/experience|work history|professional tenure/i.test(around)) continue;
    const years = numericYears(match[2]);
    if (years === null) continue;
    const qualifier = String(match[1] || '').toLowerCase();
    if (/up to|maximum|no more than/.test(qualifier)) singles.push({ min: 0, max: years, strictMin: false });
    else singles.push({ min: years, max: null, strictMin: /more than|over/.test(qualifier) });
  }
  const requirements = [...ranges, ...singles];
  return requirements.length ? {
    min: Math.max(...requirements.map((item) => item.min)),
    max: requirements.some((item) => item.max === null) ? null : Math.min(...requirements.map((item) => item.max)),
    strictMin: requirements.some((item) => item.strictMin),
    explicit: true,
  } : explicitlyNoExperience ? { min: 0, max: 0, strictMin: false, explicit: true } : null;
}

export function jdAcceptsFreshers(job = {}) {
  const experienceField = String(job.experience_required || '');
  const title = String(job.title || '');
  const description = String(job.full_description || job.description || '');
  const text = `${title}\n${experienceField}\n${description}`;
  const explicitFreshers = /\b(?:freshers?|entry[ -]?level|graduate trainee|graduate engineer|new graduates?|recent graduates?)\b/i;
  const sentences = text.split(/[.!?\n;]+/).filter((sentence) => explicitFreshers.test(sentence));
  const rejection = /\b(?:no\s+(?:freshers?|new graduates?|recent graduates?)|(?:freshers?|new graduates?|recent graduates?)[^.!?\n;]{0,50}\b(?:not eligible|not accepted|not considered|should not apply|must not apply)|not\s+(?:open|available|eligible|suitable)\s+for\s+(?:freshers?|new graduates?|recent graduates?)|only experienced (?:candidates?|applicants?))\b/i;
  const explicitlyRejected = rejection.test(text) || sentences.some((sentence) => /\b(?:cannot|can't|ineligible|exclude|excluding)\b/i.test(sentence));
  if (explicitlyRejected) return false;
  if (sentences.length) return true;

  const requirement = experienceRequirement(job);
  return Boolean(requirement && requirement.min === 0 && requirement.max !== null && requirement.max <= 1);
}

export function roleFilterReasons(job = {}) {
  const reasons = [];
  if (SENIOR_TITLE.test(String(job.title || ''))) reasons.push('title is a senior or management role');
  if (SENIOR_LEVEL_TITLE.test(String(job.title || ''))) reasons.push('title is SDE/SWE level 2 or higher, or L3/Level 3 or higher');
  const requirement = experienceRequirement(job);
  if (requirement && (requirement.min > 1 || (requirement.strictMin && requirement.min >= 1))) {
    reasons.push(`requires more than one year of experience (minimum stated: ${requirement.min}${requirement.strictMin ? '+' : ''} years)`);
  }
  if (ARCHITECT_TITLE.test(String(job.title || '')) && !jdAcceptsFreshers(job)) {
    reasons.push('architect title; the JD does not accept freshers');
  }
  return reasons;
}

export function isOverExperienceLimit(job = {}) {
  return roleFilterReasons(job).length > 0;
}

export function rolePriority(job = {}) {
  const title = String(job.title || '');
  const type = String(job.job_type || '');
  if (/\b(?:intern(?:ship)?|industrial training)\b/i.test(`${title} ${type} ${job.experience_required || ''}`)) return 0;
  if (EARLY_ROLE.test(`${title} ${type} ${job.experience_required || ''}`)) return 1;
  return 2;
}

export function roleCategory(job = {}) {
  const text = `${job.title || ''} ${job.department || ''} ${job.job_type || ''}`;
  if (/\b(?:pre[- ]?sales|sales)[- ]+(?:applications?[- ]+)?engineer\b/i.test(text)) return 'Other';
  if (/\b(?:ai|artificial intelligence|machine learning|deep learning|mlops|nlp|computer vision|generative ai|llm)\b/i.test(text)) return 'AI/ML';
  if (/\b(?:product manager|product owner|product management|product operations|product designer|product analyst)\b/i.test(text)) return 'Product';
  if (/\b(?:data|analytics|analyst|business intelligence|database|etl|data warehouse)\b/i.test(text)) return 'Data';
  if (/\b(?:software|developer|engineer|sde|swe|frontend|front[ -]?end|backend|back[ -]?end|full[ -]?stack|devops|sre|qa|quality assurance|mobile|android|ios|security engineer|cloud engineer)\b/i.test(text)) return 'Software';
  return 'Other';
}

export function inferUserRoleCategories(profile = {}) {
  const preferences = profile.preferences || {};
  const explicit = profile.role_categories || profile.job_categories || profile.job_interests
    || preferences.role_categories || preferences.job_categories || preferences.interests;
  const values = Array.isArray(explicit) ? explicit : (typeof explicit === 'string' ? explicit.split(/[;,]/) : []);
  const explicitCategories = [...new Set(values.map((value) => {
    const normalized = String(value || '').trim().toLowerCase();
    return ROLE_CATEGORIES.find((category) => category.toLowerCase() === normalized)
      || (/\b(ai|ml|machine learning)\b/.test(normalized) ? 'AI/ML'
        : /\b(product)\b/.test(normalized) ? 'Product'
          : /\b(data|analytics)\b/.test(normalized) ? 'Data'
            : /\b(software|engineering|developer|programming)\b/.test(normalized) ? 'Software'
              : normalized === 'other' ? 'Other' : null);
  }).filter(Boolean))];
  if (explicitCategories.length) return explicitCategories;

  const skills = (Array.isArray(profile.technical_skills) ? profile.technical_skills : []).join(' ');
  const inferred = [];
  if (/\b(?:ai|ml|machine learning|deep learning|nlp|computer vision|llm|generative ai)\b/i.test(skills)) inferred.push('AI/ML');
  if (/\b(?:data science|analytics|statistics|data engineering|business intelligence|etl)\b/i.test(skills)) inferred.push('Data');
  if (/\b(?:python|java|javascript|typescript|c\+\+|c#|go|rust|react|angular|vue|node(?:\.js)?|django|flask|spring|programming|software development)\b/i.test(skills)) inferred.push('Software');
  return inferred.length ? [...new Set(inferred)] : [...ROLE_CATEGORIES];
}

function candidateExperienceYears(profile = {}, resumes = []) {
  const explicitValue = profile.experience_years ?? profile.years_experience;
  if (explicitValue !== null && explicitValue !== undefined && String(explicitValue).trim() !== '') {
    const explicit = Number(explicitValue);
    if (Number.isFinite(explicit) && explicit >= 0) return explicit;
  }

  const monthPattern = `(?:${MONTHS})\\.?\\s+`;
  const datePattern = `((?:${monthPattern})?(?:19|20)\\d{2})`;
  const rangePattern = new RegExp(`${datePattern}\\s*(?:-|to|\\u2013|\\u2014)\\s*(${datePattern}|present|current|now)`, 'gi');
  const intervals = [];
  for (const resume of resumes || []) {
    const lines = resume?.parsed_data?.experience;
    for (const line of Array.isArray(lines) ? lines : []) {
      for (const match of String(line || '').matchAll(rangePattern)) {
        const start = dateToMonth(match[1]);
        const end = /present|current|now/i.test(match[2]) ? currentMonth() : dateToMonth(match[2]);
        if (start !== null && end !== null && end >= start) intervals.push([start, end]);
      }
    }
  }
  if (!intervals.length) return null;
  intervals.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const interval of intervals) {
    const previous = merged[merged.length - 1];
    if (previous && interval[0] <= previous[1] + 1) previous[1] = Math.max(previous[1], interval[1]);
    else merged.push([...interval]);
  }
  const months = merged.reduce((total, [start, end]) => total + end - start + 1, 0);
  return months / 12;
}

function dateToMonth(value) {
  const text = String(value || '').toLowerCase();
  const year = Number(text.match(/(?:19|20)\d{2}/)?.[0]);
  if (!year) return null;
  const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const monthText = text.match(new RegExp(`\\b(${MONTHS})\\b`))?.[1]?.slice(0, 3);
  const month = Math.max(0, monthNames.indexOf(monthText));
  return year * 12 + month;
}

function currentMonth() {
  const now = new Date();
  return now.getFullYear() * 12 + now.getMonth();
}

function scoreExperience(job, profile, resumes) {
  const requirement = experienceRequirement(job);
  const years = candidateExperienceYears(profile, resumes);
  if (!requirement) return { score: null, note: 'Experience requirement not stated in the job post.', state: 'not_stated' };
  if (years === null) return { score: null, note: 'Candidate experience history is not available to compare.', state: 'candidate_unknown' };

  const unmetMinimum = requirement.strictMin ? years <= requirement.min : years < requirement.min;
  if (unmetMinimum) {
    const gap = requirement.min - years + (requirement.strictMin ? 0.25 : 0);
    return {
      score: Math.max(0, Math.round(100 - gap * 35)),
      note: `Resume evidence: about ${years.toFixed(1)} years; role asks for ${requirement.strictMin ? 'more than ' : 'at least '}${requirement.min}.`,
      state: 'scored',
    };
  }
  if (requirement.max !== null && years > requirement.max) {
    return { score: 80, note: `Resume evidence: about ${years.toFixed(1)} years; above the job post's stated range.`, state: 'scored' };
  }
  return { score: 100, note: `Resume evidence: about ${years.toFixed(1)} years; meets the stated requirement.`, state: 'scored' };
}

function scoreSkills(job, profile = {}) {
  const required = [...new Set((job.required_skills || []).filter(Boolean).map((skill) => String(skill).trim()))];
  const preferred = [...new Set((job.preferred_skills || []).filter(Boolean).map((skill) => String(skill).trim()))];
  const userSkills = (profile.technical_skills || []).filter(Boolean).map((skill) => String(skill).trim());
  if (!required.length && !preferred.length) return { score: null, note: 'Skills requirement not stated in the job post.', matched: [], total: 0 };
  if (!userSkills.length) return { score: null, note: 'Candidate skills are not available to compare.', matched: [], total: required.length + preferred.length };
  const matchedRequired = required.filter((need) => userSkills.some((have) => isSkillMatch(have, need)));
  const matchedPreferred = preferred.filter((need) => userSkills.some((have) => isSkillMatch(have, need)));
  const score = required.length
    ? (matchedRequired.length / required.length) * (preferred.length ? 85 : 100) + (preferred.length ? (matchedPreferred.length / preferred.length) * 15 : 0)
    : (matchedPreferred.length / preferred.length) * 100;
  return {
    score: Math.round(score),
    note: `${matchedRequired.length} of ${required.length} required skills matched${preferred.length ? `; ${matchedPreferred.length} of ${preferred.length} preferred matched` : ''}.`,
    matched: [...matchedRequired, ...matchedPreferred].map(canonicalSkill),
    total: required.length + preferred.length,
  };
}

function degreeSourceSentences(source) {
  const marker = '\uE000';
  const protectedText = source.replace(/\b(?:B|M)\.(?:Tech|E|Sc|S|Com|A)\.?|Ph\.D\.?/gi, (value) => value.replace(/\./g, marker));
  return protectedText.split(/(?<=[.!?])\s+|\r?\n+/)
    .map((sentence) => sentence.replaceAll(marker, '.').trim())
    .filter(Boolean);
}

export function degreeEligibility(job = {}, profile = {}) {
  const source = String(job.full_description || job.description || '');
  const degreeLevels = [
    { key: 'doctorate', label: 'Doctoral', rank: 4, pattern: /\b(?:doctorate|doctoral|ph\s*\.?\s*d\s*\.?)\b/i },
    { key: 'master', label: "Master's", rank: 3, pattern: /\b(?:master(?:'s|s)?|m\s*\.?\s*(?:tech|e|sc)|msc|mca|mba|postgraduate)\b/i },
    { key: 'bachelor', label: "Bachelor's", rank: 2, pattern: /\b(?:bachelor(?:'s|s)?|b\s*\.?\s*(?:tech|e|sc|eng|s|a|com)|bsc|bca|undergraduate)\b/i },
    { key: 'associate', label: "Associate's", rank: 1, pattern: /\bassociate(?:'s|s)?\s+degree\b/i },
    { key: 'diploma', label: 'Diploma', rank: 0, pattern: /\bdiploma\b/i },
  ];
  const fields = [
    { key: 'computer science', label: 'Computer Science', pattern: /\b(?:computer science(?:\s*(?:&|and)\s*engineering)?|computer engineering|cse|cs)\b/i },
    { key: 'information technology', label: 'Information Technology', pattern: /\b(?:information technology|information systems|it degree)\b/i },
    { key: 'electrical', label: 'Electrical Engineering', pattern: /\b(?:electrical(?:\s*(?:&|and)\s*electronics?)?(?: engineering)?|eee)\b/i },
    { key: 'electronics', label: 'Electronics / ECE', pattern: /\b(?:electronics?(?: and communication)?(?: engineering)?|ece|eie)\b/i },
    { key: 'mechanical', label: 'Mechanical Engineering', pattern: /\bmechanical(?: engineering)?\b/i },
    { key: 'civil', label: 'Civil Engineering', pattern: /\bcivil(?: engineering)?\b/i },
    { key: 'data science', label: 'Data Science', pattern: /\bdata science\b/i },
    { key: 'artificial intelligence', label: 'Artificial Intelligence', pattern: /\b(?:artificial intelligence|machine learning|ai\/ml)\b/i },
    { key: 'software engineering', label: 'Software Engineering', pattern: /\bsoftware engineering\b/i },
    { key: 'cybersecurity', label: 'Cybersecurity', pattern: /\b(?:cybersecurity|information security)\b/i },
    { key: 'mathematics', label: 'Mathematics', pattern: /\b(?:mathematics|maths?|statistics)\b/i },
    { key: 'finance', label: 'Finance', pattern: /\bfinance\b/i },
    { key: 'accounting', label: 'Accounting', pattern: /\baccount(?:ing|ancy)\b/i },
    { key: 'economics', label: 'Economics', pattern: /\beconomics?\b/i },
    { key: 'business', label: 'Business', pattern: /\b(?:business|commerce|management)\b/i },
    { key: 'physics', label: 'Physics', pattern: /\bphysics\b/i },
    { key: 'chemistry', label: 'Chemistry', pattern: /\bchemistry\b/i },
    { key: 'biotechnology', label: 'Biotechnology', pattern: /\b(?:biotechnology|biomedical|biology)\b/i },
    { key: 'any_branch', label: 'Any branch', pattern: /\bany(?:\s+engineering)?\s+(?:branches?|disciplines?|fields?)\b/i },
  ];
  const degreePattern = /\b(?:degree|bachelor|master|undergraduate|postgraduate|doctorate|doctoral|ph\s*\.?\s*d|associate|diploma|bca|bsc|msc|mca|mba|b\s*\.?\s*(?:tech|e|sc|eng|s|a|com)|m\s*\.?\s*(?:tech|e|sc))\b/i;
  const sourceSentences = [...new Set(degreeSourceSentences(source).filter((sentence) => degreePattern.test(sentence)
    && !/\b(?:preferred|preferably|nice to have|a plus|optional)\b/i.test(sentence)))];
  const levelEntries = degreeLevels.filter((level) => sourceSentences.some((sentence) => level.pattern.test(sentence)));
  const fieldEntries = fields.map((field) => {
    const mention = sourceSentences.map((sentence) => sentence.match(field.pattern)?.[0]).find(Boolean);
    return mention ? { ...field, mention } : null;
  }).filter(Boolean);
  const requirements = {
    allowed_degree_levels: levelEntries.map(({ key, label }) => ({ key, label })),
    allowed_branches: fieldEntries.map(({ key, mention }) => ({ key, label: mention })),
    related_field_accepted: sourceSentences.some((sentence) => /\brelated fields?\b/i.test(sentence)),
    source_sentence: sourceSentences[0] || '',
    source_sentences: sourceSentences,
  };
  const base = { requirements, required_field: requirements.allowed_branches[0]?.label || '' };
  if (!sourceSentences.length) return { ...base, status: 'not_stated', label: 'Not stated', note: 'The job description does not state a degree requirement.' };
  if (!requirements.allowed_degree_levels.length && !requirements.allowed_branches.length) {
    return { ...base, status: 'not_stated', label: 'Not stated', note: 'The job mentions a degree but does not state an allowed level or branch.' };
  }

  const candidateDegree = String(profile.degree || '');
  const candidateText = `${candidateDegree} ${profile.specialization || ''}`.replace(/\./g, ' ');
  if (!candidateText.trim()) return { ...base, status: 'not_stated', label: 'Not stated', note: 'Add your degree and branch in Profile to check this requirement.' };

  const candidateLevels = degreeLevels.filter((level) => level.pattern.test(candidateDegree));
  const candidateFields = fields.filter((field) => field.pattern.test(candidateText));
  const candidateBranchProvided = candidateFields.length > 0 || Boolean(String(profile.specialization || '').trim());
  const matchedLevels = levelEntries.filter((required) => candidateLevels.some((candidate) => candidate.rank >= required.rank)).map((level) => level.key);
  const matchedBranches = fieldEntries.filter((required) => required.key === 'any_branch'
    ? Boolean(candidateText.trim())
    : candidateFields.some((candidate) => candidate.key === required.key)).map((field) => field.key);
  const levelRequired = levelEntries.length > 0;
  const levelMatch = !levelRequired || matchedLevels.length > 0;
  const branchRequired = fieldEntries.some((field) => field.key !== 'any_branch');
  const branchMatch = !branchRequired || matchedBranches.length > 0;
  const relatedFieldMatch = branchRequired && !branchMatch && requirements.related_field_accepted && candidateBranchProvided;
  const enrichedRequirements = {
    ...requirements,
    matched_degree_levels: matchedLevels,
    matched_branches: matchedBranches,
    related_field_match: relatedFieldMatch,
  };
  const resultBase = { ...base, requirements: enrichedRequirements };

  if (levelRequired && !candidateLevels.length) {
    return { ...resultBase, status: 'not_stated', label: 'Not stated', note: 'Your degree level is not available in Profile, so it cannot be checked against the JD.' };
  }
  if (branchRequired && !candidateBranchProvided) {
    return { ...resultBase, status: 'not_stated', label: 'Not stated', note: 'Your branch is not available in Profile, so it cannot be checked against the JD.' };
  }
  if (branchRequired && !candidateFields.length && !relatedFieldMatch) {
    return { ...resultBase, status: 'not_stated', label: 'Not stated', note: 'Your profile branch could not be matched to a recognized field, so it cannot be checked against the JD.' };
  }
  if (!levelMatch) {
    const note = `JD allows ${requirements.allowed_degree_levels.map((level) => level.label).join(' or ')}; Profile lists ${candidateLevels.map((level) => level.label).join(' / ')}.`;
    return { ...resultBase, status: 'not_eligible', label: 'Not eligible', note, reasons: [note] };
  }
  if (!branchMatch && relatedFieldMatch) {
    return { ...resultBase, status: 'check_with_recruiter', label: 'Check with recruiter', note: 'The JD accepts a related field, but your branch is not named explicitly.' };
  }
  if (!branchMatch) {
    const note = `JD lists ${requirements.allowed_branches.map((field) => field.label).join(' or ')} and does not mention related fields.`;
    return { ...resultBase, status: 'not_eligible', label: 'Not eligible', note, reasons: [note] };
  }
  return { ...resultBase, status: 'eligible', label: 'Eligible', note: 'Your degree level and branch match the JD.' };
}

function scoreDegree(job, profile = {}) {
  const eligibility = degreeEligibility(job, profile);
  if (eligibility.status === 'not_eligible') return { score: 0, note: eligibility.note, eligibility };
  if (eligibility.status !== 'eligible') return { score: null, note: eligibility.note, eligibility };
  return { score: 100, note: eligibility.note, eligibility };
}

export function scoreJob(match, profile = {}, resumes = []) {
  const job = match?.job || match || {};
  const skills = scoreSkills(job, profile);
  const experience = scoreExperience(job, profile, resumes);
  const degree = scoreDegree(job, profile);
  const weighted = [
    { score: skills.score, weight: 0.5 },
    { score: experience.score, weight: 0.25 },
    { score: degree.score, weight: 0.25 },
  ].filter((item) => item.score !== null);
  const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0);
  const enoughInfo = skills.score !== null;
  const overall = enoughInfo && totalWeight
    ? Math.round(weighted.reduce((sum, item) => sum + item.score * item.weight, 0) / totalWeight)
    : null;
  return {
    overall,
    scoreLabel: skills.score === null
      ? 'Not enough info'
      : experience.score === null
        ? 'Partial: experience not stated'
        : `${overall}%`,
    priority: rolePriority(job),
    skills,
    experience,
    degree,
    eligibility: degree.eligibility,
  };
}

function normalizedHeading(value) {
  return String(value || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/[^a-z0-9]+/gi, ' ').trim().toLowerCase();
}

export function formatJobDescription(job = {}) {
  const raw = String(job.full_description || job.description || '').trim();
  if (!raw) return [];
  const blocks = [];
  const pushText = (text, heading = false) => {
    const lines = String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    let bullets = [];
    const flushBullets = () => {
      if (bullets.length) blocks.push({ type: 'list', items: bullets });
      bullets = [];
    };
    for (const line of lines) {
      const bullet = line.match(/^(?:[•●▪*-]|\d+[.)])\s+(.+)$/);
      if (bullet) {
        bullets.push(bullet[1]);
        continue;
      }
      flushBullets();
      const isHeading = heading || /^(?:responsibilities|requirements|qualifications|what you(?:'|’)ll do|what we(?:'|’)re looking for|preferred qualifications|about the role|skills|education)\s*:??$/i.test(line)
        || (line.endsWith(':') && line.length < 90);
      blocks.push({ type: isHeading ? 'heading' : 'paragraph', text: line.replace(/:$/, '') });
    }
    flushBullets();
  };
  const textOf = (node) => {
    if (node.nodeType === 3) return node.nodeValue || '';
    if (node.nodeType !== 1) return '';
    if (node.tagName.toLowerCase() === 'br') return '\n';
    return [...node.childNodes].map(textOf).join('');
  };
  const walk = (node) => {
    if (node.nodeType === 3) {
      if (node.nodeValue?.trim()) pushText(node.nodeValue);
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'noscript') return;
    if (tag === 'ul' || tag === 'ol') {
      const items = [...node.querySelectorAll(':scope > li')].map((item) => textOf(item).trim()).filter(Boolean);
      if (items.length) blocks.push({ type: 'list', items });
      return;
    }
    if (/^h[1-6]$/.test(tag)) {
      pushText(textOf(node), true);
      return;
    }
    if (tag === 'p') {
      pushText(textOf(node));
      return;
    }
    for (const child of node.childNodes) walk(child);
  };

  if (typeof DOMParser !== 'undefined') {
    const document = new DOMParser().parseFromString(raw, 'text/html');
    for (const node of document.body.childNodes) walk(node);
  } else {
    pushText(raw.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''));
  }

  const title = normalizedHeading(job.title);
  const company = normalizedHeading(job.company_name);
  const headings = new Set([title, company].filter(Boolean));
  const combinedHeadings = new Set([
    normalizedHeading(`${job.title || ''} ${job.company_name || ''}`),
    normalizedHeading(`${job.title || ''} at ${job.company_name || ''}`),
    normalizedHeading(`${job.company_name || ''} ${job.title || ''}`),
  ]);
  while (blocks.length) {
    const first = normalizedHeading(blocks[0].text || blocks[0].items?.[0]);
    if ((blocks[0].type === 'heading' || blocks[0].type === 'paragraph')
      && (headings.has(first) || combinedHeadings.has(first) || /^(?:job )?(?:title|company) /.test(first))) blocks.shift();
    else break;
  }
  return blocks;
}

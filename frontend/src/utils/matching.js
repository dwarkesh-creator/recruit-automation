// Truthful, exact-token job matching, recruiter contact extraction, and resume tailoring helpers.
// - Never matches substrings across unrelated tokens (fixes "REST APIs" matching "REST").
// - Never guesses recruiter emails or scrapes external sites.
// - Never adds skills, metrics, or employers the candidate does not have.

const SKILL_ALIASES = {
  js: 'javascript',
  ts: 'typescript',
  postgres: 'postgresql',
  psql: 'postgresql',
  k8s: 'kubernetes',
  reactjs: 'react',
  'react.js': 'react',
  nodejs: 'node.js',
  nextjs: 'next.js',
  expressjs: 'express.js',
  vuejs: 'vue.js',
  aws: 'amazon web services',
  gcp: 'google cloud',
  ml: 'machine learning',
  dsa: 'data structures',
  'rest api': 'rest apis',
  restful: 'rest apis',
  'restful api': 'rest apis',
  'restful apis': 'rest apis',
};

const STOP_EMAIL_PREFIXES = [
  'noreply@',
  'no-reply@',
  'donotreply@',
  'do-not-reply@',
  'privacy@',
  'legal@',
  'abuse@',
  'security@',
  'support@',
  'example@',
];

export function canonicalSkill(raw = '') {
  const clean = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return SKILL_ALIASES[clean] || clean;
}

export function isSkillMatch(userSkill, jobSkill) {
  const u = canonicalSkill(userSkill);
  const j = canonicalSkill(jobSkill);
  if (!u || !j) return false;
  return u === j;
}

export function extractRecruiterContactFromPost(text = '', explicitEmail = null) {
  if (explicitEmail && /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(explicitEmail.trim())) {
    const low = explicitEmail.trim().toLowerCase();
    if (!STOP_EMAIL_PREFIXES.some((p) => low.startsWith(p))) {
      return { email: explicitEmail.trim(), linkedin: '', source: 'job_post' };
    }
  }

  const cleanText = String(text || '');
  const emails = cleanText.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g) || [];
  let validEmail = '';
  for (const e of emails) {
    const low = e.toLowerCase();
    if (STOP_EMAIL_PREFIXES.some((p) => low.startsWith(p))) continue;
    if (/\.(png|jpg|jpeg|svg|webp)$|example\.com$/i.test(low)) continue;
    validEmail = e;
    break;
  }

  const liMatch = cleanText.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[\w-]+\/?/i);
  const validLinkedin = liMatch ? liMatch[0] : '';

  if (!validEmail && !validLinkedin) return null;
  return { email: validEmail, linkedin: validLinkedin, source: 'job_post' };
}

/**
 * Compute a transparent profile-based match score + at most 2 short factual reasons.
 * Returns match_score: null when the profile or job lacks enough real data.
 */
export function computeMatchForProfile(matchItem, profile = {}) {
  const job = matchItem?.job || {};
  const userSkills = Array.isArray(profile?.technical_skills)
    ? profile.technical_skills.map((s) => String(s).trim()).filter(Boolean)
    : [];
  const jobSkills = Array.isArray(job.required_skills)
    ? job.required_skills.map((s) => String(s).trim()).filter(Boolean)
    : [];
  const prefLocations = Array.isArray(profile?.preferences?.locations)
    ? profile.preferences.locations.map((l) => String(l).trim().toLowerCase()).filter(Boolean)
    : [];

  // Not enough data -> hide score rather than inventing one
  if (userSkills.length === 0 || jobSkills.length === 0) {
    return {
      ...matchItem,
      match_score: null,
      skill_match_score: null,
      match_details: {
        matched_skills: [],
        reasons: [],
      },
    };
  }

  const matchedSkills = jobSkills.filter((js) => userSkills.some((us) => isSkillMatch(us, js)));
  const skillRatio = matchedSkills.length / jobSkills.length;

  // Preference / location bonus only if user actually set location preferences
  const locText = `${job.location || ''} ${job.work_type || ''}`.toLowerCase();
  const locMatched =
    prefLocations.length > 0 &&
    prefLocations.some((pl) => locText.includes(pl) || (pl === 'remote' && locText.includes('remote')));

  // Academic context check only when grad year is provided and job explicitly looks entry-level / fresher
  const hasGradYear = Boolean(profile?.graduation_year);
  const entryFriendly = /\b(fresher|graduate|intern|entry|junior|trainee|sde\s*1|sde\s*i)\b/i.test(
    `${job.title || ''} ${job.experience_required || ''}`
  );

  // Weighted score strictly from real signals present
  let weightedSum = skillRatio * 100 * 0.75;
  let totalWeight = 0.75;

  if (prefLocations.length > 0) {
    weightedSum += (locMatched ? 100 : 25) * 0.15;
    totalWeight += 0.15;
  }
  if (hasGradYear && entryFriendly) {
    weightedSum += 90 * 0.1;
    totalWeight += 0.1;
  }

  const finalScore = Math.round(weightedSum / totalWeight);

  const reasons = [];
  if (matchedSkills.length > 0) {
    reasons.push(
      `Matches ${matchedSkills.length} of ${jobSkills.length} listed skills: ${matchedSkills.slice(0, 3).join(', ')}`
    );
  } else {
    reasons.push(`0 of ${jobSkills.length} listed skills match your profile yet`);
  }

  if (locMatched) {
    reasons.push(`${job.work_type === 'Remote' ? 'Remote' : job.location} matches your location preference`);
  } else if (hasGradYear && entryFriendly) {
    reasons.push(`Entry-level role aligned with ${profile.graduation_year} graduate profile`);
  } else if (job.location) {
    reasons.push(`Location listed: ${job.location}`);
  }

  return {
    ...matchItem,
    match_score: finalScore,
    skill_match_score: Math.round(skillRatio * 100),
    match_details: {
      matched_skills: matchedSkills.map((s) => canonicalSkill(s)),
      reasons: reasons.slice(0, 2),
    },
  };
}

/**
 * Build editable email & LinkedIn drafts strictly from real profile facts.
 * Works even without a resume (resumes are only needed for resume tailoring).
 */
export function buildOutreachDrafts(profile = {}, job = {}) {
  const fullName = String(profile?.full_name || '').trim() || 'Candidate';
  const email = String(profile?.email || '').trim();
  const degree = String(profile?.degree || '').trim();
  const branch = String(profile?.specialization || '').trim();
  const gradYear = profile?.graduation_year || '';
  const userSkills = Array.isArray(profile?.technical_skills) ? profile.technical_skills : [];
  const jobSkills = Array.isArray(job?.required_skills) ? job.required_skills : [];

  const matched = userSkills.filter((us) => jobSkills.some((js) => isSkillMatch(us, js)));
  const skillPhrase =
    matched.length > 0
      ? matched.slice(0, 4).join(', ')
      : userSkills.length > 0
      ? userSkills.slice(0, 4).join(', ')
      : 'software development';

  const company = String(job?.company_name || 'your team').trim();
  const role = String(job?.title || 'the open role').trim();
  const eduPart = degree ? `, a ${degree}${branch ? ` (${branch})` : ''}${gradYear ? ` ${gradYear}` : ''} candidate` : '';

  const emailSubject = `Application: ${role} — ${fullName}`;
  const emailBody = [
    `Hi ${company} Hiring Team,`,
    '',
    `I'm ${fullName}${eduPart} interested in the ${role} role at ${company}.`,
    `My background includes ${skillPhrase}, which maps directly to this opening.`,
    `I'm applying through your official job posting and would be glad to share my resume or answer any questions.`,
    '',
    'Best regards,',
    fullName,
    ...(email ? [email] : []),
  ].join('\n');

  const linkedinShort = `Hi! I'm ${fullName}. I'm interested in the ${role} role at ${company} and applying via your official post. My skills include ${skillPhrase} — would love to connect.`.slice(0, 295);

  const linkedinMessage = [
    `Hi ${company} team,`,
    '',
    `I'm ${fullName}${eduPart} applying to the ${role} role.`,
    `Relevant skills from my profile: ${skillPhrase}.`,
    `Thank you for your time — happy to share my resume or discuss the role.`,
    '',
    `— ${fullName}`,
  ].join('\n');

  return {
    email_subject: emailSubject,
    email_body: emailBody,
    linkedin_short: linkedinShort,
    linkedin_message: linkedinMessage,
  };
}

/**
 * Client-side truthful resume tailoring for Demo mode when backend isn't used.
 * Strictly reorders existing skills & bullets only — NEVER adds skills.
 */
export function buildLocalTailoredResume(profile = {}, resume = null, job = {}) {
  if (!resume) {
    return {
      has_resume: false,
      message: 'Upload a PDF or DOCX resume in Profile to unlock tailored resumes.',
    };
  }
  const parsed = resume.parsed_data || {};
  const userSkills = Array.isArray(profile?.technical_skills) && profile.technical_skills.length > 0
    ? profile.technical_skills
    : Array.isArray(parsed.skills)
    ? parsed.skills
    : [];
  const jobSkills = Array.isArray(job?.required_skills) ? job.required_skills : [];

  const matchedSkills = userSkills.filter((us) => jobSkills.some((js) => isSkillMatch(us, js)));
  const otherSkills = userSkills.filter((us) => !matchedSkills.includes(us));
  const orderedSkills = [...matchedSkills, ...otherSkills];

  const fullName = String(profile?.full_name || '').trim() || 'Candidate';
  const lines = [fullName];
  if (profile?.email) lines.push(profile.email);
  lines.push('');

  if (orderedSkills.length > 0) {
    lines.push('SKILLS (Matched to role listed first)');
    lines.push(orderedSkills.join(', '));
    lines.push('');
  }

  const bullets = [...(parsed.experience || []), ...(parsed.projects || [])];
  if (bullets.length > 0) {
    const scored = bullets.map((b, idx) => {
      const low = String(b).toLowerCase();
      const hits = matchedSkills.filter((ms) => low.includes(canonicalSkill(ms))).length;
      return { b, hits, idx };
    });
    scored.sort((a, b) => b.hits - a.hits || a.idx - b.idx);
    lines.push('EXPERIENCE & PROJECTS (Reordered for relevance)');
    scored.slice(0, 8).forEach((x) => lines.push(`- ${x.b}`));
    lines.push('');
  }

  const eduParts = [profile?.degree, profile?.specialization].filter(Boolean).join(' — ');
  if (eduParts || profile?.graduation_year || profile?.cgpa) {
    let eduLine = eduParts;
    if (profile?.graduation_year) eduLine += `${eduLine ? ' ' : ''}(Class of ${profile.graduation_year})`;
    if (profile?.cgpa !== undefined && profile?.cgpa !== null && profile?.cgpa !== '') {
      eduLine += `${eduLine ? ' | ' : ''}CGPA: ${profile.cgpa}`;
    }
    lines.push('EDUCATION');
    lines.push(eduLine);
  }

  return {
    has_resume: true,
    truth_guarantee: 'Reordered from your uploaded resume and profile. Zero skills, employers, or metrics added.',
    skills_added: [],
    matched_skills: matchedSkills,
    other_skills: otherSkills,
    plain_text: lines.join('\n').trim(),
    drafts: buildOutreachDrafts(profile, job),
    recruiter_contact: extractRecruiterContactFromPost(
      job.full_description || job.description || '',
      job.recruiter_email
    ),
  };
}

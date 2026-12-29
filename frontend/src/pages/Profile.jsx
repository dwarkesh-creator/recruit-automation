import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { CloudUpload, Github, Plus, X, Save, FileText, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';
import { candidateAPI } from '../services/api';
import { useApp } from '../context/AppContext';
import { fetchGitHubProfile, getDiceBearAvatarUrl, analyzeResumeLocally } from '../services/freeApis';

export default function Profile() {
  const {
    isDemoMode,
    demoProfile,
    setDemoProfile,
    demoResumes,
    addDemoResume,
    apiSettings,
    updateApiSettings,
  } = useApp();

  const [profile, setProfile] = useState(demoProfile);
  const [resumes, setResumes] = useState(demoResumes);
  const [loading, setLoading] = useState(false);
  const [skillInput, setSkillInput] = useState('');
  const [locationInput, setLocationInput] = useState('');
  const [ghUser, setGhUser] = useState(demoProfile.github_username || '');
  const [ghLoading, setGhLoading] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [hfToken, setHfToken] = useState(apiSettings.hfToken || '');

  useEffect(() => {
    if (isDemoMode) return;
    (async () => {
      try {
        const [pRes, rRes] = await Promise.all([
          candidateAPI.getProfile(),
          candidateAPI.getResumes(),
        ]);
        if (pRes.data) setProfile({ ...demoProfile, ...pRes.data });
        if (rRes.data) setResumes(rRes.data);
      } catch {
        // Keep demo values editable
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemoMode]);

  const avatarUrl =
    profile.avatar_url ||
    getDiceBearAvatarUrl(profile.avatar_seed || profile.full_name || 'RecruitOS', apiSettings.avatarStyle);

  const localAts = analyzeResumeLocally(
    resumes[0]?.file_name || 'resume.pdf',
    profile.technical_skills || [],
    ['Python', 'React', 'TypeScript', 'Java', 'SQL', 'Docker', 'AWS', 'REST APIs']
  );

  const handleGitHubImport = async () => {
    if (!ghUser.trim()) return toast.error('Enter a GitHub username');
    setGhLoading(true);
    try {
      const data = await fetchGitHubProfile(ghUser);
      const mergedSkills = Array.from(
        new Set([...(profile.technical_skills || []), ...(data.top_languages || [])])
      );
      const updated = {
        ...profile,
        github_url: data.html_url,
        github_username: data.login,
        avatar_url: data.avatar_url,
        technical_skills: mergedSkills,
      };
      setProfile(updated);
      setDemoProfile(updated);
      toast.success(`Imported ${data.top_languages.length} languages from @${data.login}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setGhLoading(false);
    }
  };

  const handleResumeUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    try {
      if (!isDemoMode) await candidateAPI.uploadResume(file).catch(() => {});
      const analysis = analyzeResumeLocally(file.name, profile.technical_skills || [], [
        'Python', 'React', 'SQL', 'Docker', 'AWS', 'TypeScript',
      ]);
      const newResume = {
        id: Date.now(),
        file_name: file.name,
        ats_score: analysis.score,
        uploaded_at: new Date().toISOString(),
      };
      addDemoResume(newResume);
      setResumes((prev) => [newResume, ...prev]);
      toast.success(`Resume analyzed — ATS score ${analysis.score}/100`);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (!isDemoMode) await candidateAPI.createProfile(profile).catch(() => {});
      setDemoProfile(profile);
      updateApiSettings({ hfToken: hfToken.trim() });
      toast.success('Profile saved');
    } finally {
      setLoading(false);
    }
  };

  const addSkill = () => {
    const val = skillInput.trim();
    if (!val) return;
    if (!(profile.technical_skills || []).some((s) => s.toLowerCase() === val.toLowerCase())) {
      setProfile({ ...profile, technical_skills: [...(profile.technical_skills || []), val] });
    }
    setSkillInput('');
  };

  const addLocation = () => {
    const val = locationInput.trim();
    if (!val) return;
    const locs = profile.preferences?.locations || [];
    setProfile({ ...profile, preferences: { ...profile.preferences, locations: [...locs, val] } });
    setLocationInput('');
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={avatarUrl}
            alt={profile.full_name}
            className="h-14 w-14 rounded-2xl border border-slate-200 bg-slate-100 object-cover"
          />
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              {profile.full_name || 'Your Profile'}
            </h1>
            <p className="text-sm text-slate-500">
              {profile.degree} · {profile.specialization}
            </p>
          </div>
        </div>
        <button type="submit" disabled={loading} className="btn-primary shrink-0">
          <Save className="h-4 w-4" />
          {loading ? 'Saving...' : 'Save changes'}
        </button>
      </div>

      {/* Resume Upload */}
      <div className="surface-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">Resume</h2>
            <p className="text-xs text-slate-500">Upload a PDF or DOCX to check ATS readiness</p>
          </div>
          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 font-mono text-xs font-semibold text-emerald-700">
            ATS {localAts.score}/100
          </span>
        </div>

        <label className="block cursor-pointer rounded-xl border-2 border-dashed border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/30 p-6 text-center transition-colors">
          <CloudUpload className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-2 text-sm font-medium text-slate-800">Click to upload resume</p>
          <p className="mt-0.5 text-xs text-slate-500">PDF or DOCX, up to 10MB</p>
          <input type="file" accept=".pdf,.docx" onChange={handleResumeUpload} className="hidden" />
        </label>

        {resumes.length > 0 && (
          <div className="space-y-2">
            {resumes.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-2.5 text-sm">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="h-4 w-4 text-slate-400 shrink-0" />
                  <span className="text-slate-800 truncate">{r.file_name}</span>
                </div>
                <span className="font-mono text-xs font-medium text-emerald-700 shrink-0">{r.ats_score}/100</span>
              </div>
            ))}
          </div>
        )}

        {localAts.missing.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-xs text-slate-500 mr-1">Suggested:</span>
            {localAts.missing.map((kw) => (
              <button
                key={kw}
                type="button"
                onClick={() => setProfile({ ...profile, technical_skills: [...(profile.technical_skills || []), kw] })}
                className="rounded-full bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 px-2.5 py-0.5 text-xs text-slate-600 transition-colors"
              >
                + {kw}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Education */}
      <div className="surface-card p-6 space-y-4">
        <h2 className="font-display text-base font-bold text-slate-900">Education</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label-clean">Full name</label>
            <input type="text" value={profile.full_name || ''} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} className="input-clean" />
          </div>
          <div>
            <label className="label-clean">Degree</label>
            <input type="text" value={profile.degree || ''} onChange={(e) => setProfile({ ...profile, degree: e.target.value })} className="input-clean" />
          </div>
          <div>
            <label className="label-clean">Specialization</label>
            <input type="text" value={profile.specialization || ''} onChange={(e) => setProfile({ ...profile, specialization: e.target.value })} className="input-clean" />
          </div>
          <div>
            <label className="label-clean">Institution</label>
            <input type="text" value={profile.institution || ''} onChange={(e) => setProfile({ ...profile, institution: e.target.value })} className="input-clean" />
          </div>
          <div>
            <label className="label-clean">CGPA</label>
            <input type="number" step="0.01" min="0" max="10" value={profile.cgpa || ''} onChange={(e) => setProfile({ ...profile, cgpa: parseFloat(e.target.value) || 0 })} className="input-clean" />
          </div>
          <div>
            <label className="label-clean">Graduation year</label>
            <input type="number" value={profile.graduation_year || ''} onChange={(e) => setProfile({ ...profile, graduation_year: parseInt(e.target.value, 10) || 2026 })} className="input-clean" />
          </div>
        </div>
      </div>

      {/* Skills + GitHub Import */}
      <div className="surface-card p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">Skills</h2>
            <p className="text-xs text-slate-500">Add manually or import languages from GitHub</p>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={ghUser}
              onChange={(e) => setGhUser(e.target.value)}
              placeholder="GitHub username"
              className="input-clean py-1.5 text-xs w-40"
            />
            <button type="button" onClick={handleGitHubImport} disabled={ghLoading} className="btn-secondary py-1.5 px-3 text-xs shrink-0">
              {ghLoading ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Github className="h-3.5 w-3.5" />}
              Import
            </button>
          </div>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={skillInput}
            onChange={(e) => setSkillInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSkill())}
            placeholder="Add a skill (e.g. React, Python, SQL)"
            className="input-clean flex-1"
          />
          <button type="button" onClick={addSkill} className="btn-secondary px-4">
            <Plus className="h-4 w-4" /> Add
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {(profile.technical_skills || []).map((skill, idx) => (
            <span key={`${skill}-${idx}`} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-800">
              {skill}
              <button
                type="button"
                onClick={() => setProfile({ ...profile, technical_skills: profile.technical_skills.filter((_, i) => i !== idx) })}
                className="text-slate-400 hover:text-slate-800"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* Preferences & Links */}
      <div className="surface-card p-6 space-y-5">
        <h2 className="font-display text-base font-bold text-slate-900">Preferences &amp; links</h2>

        <div className="space-y-2.5">
          <label className="label-clean">Preferred locations</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={locationInput}
              onChange={(e) => setLocationInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addLocation())}
              placeholder="Bangalore, Hyderabad, Remote..."
              className="input-clean flex-1"
            />
            <button type="button" onClick={addLocation} className="btn-secondary px-4">Add</button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(profile.preferences?.locations || []).map((loc, idx) => (
              <span key={`${loc}-${idx}`} className="badge-neutral">
                {loc}
                <button
                  type="button"
                  onClick={() =>
                    setProfile({
                      ...profile,
                      preferences: { ...profile.preferences, locations: profile.preferences.locations.filter((_, i) => i !== idx) },
                    })
                  }
                  className="text-slate-400 hover:text-slate-800 ml-1"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label-clean">
              Min package: ₹{((profile.preferences?.min_package || 400000) / 100000).toFixed(1)}L / yr
            </label>
            <input
              type="range"
              min={200000}
              max={2000000}
              step={50000}
              value={profile.preferences?.min_package || 400000}
              onChange={(e) => setProfile({ ...profile, preferences: { ...profile.preferences, min_package: Number(e.target.value) } })}
              className="w-full accent-indigo-600"
            />
          </div>
          <div>
            <label className="label-clean">
              Max package: ₹{((profile.preferences?.max_package || 1000000) / 100000).toFixed(1)}L / yr
            </label>
            <input
              type="range"
              min={300000}
              max={3500000}
              step={50000}
              value={profile.preferences?.max_package || 1000000}
              onChange={(e) => setProfile({ ...profile, preferences: { ...profile.preferences, max_package: Number(e.target.value) } })}
              className="w-full accent-indigo-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div>
            <label className="label-clean">LinkedIn URL</label>
            <input type="url" value={profile.linkedin_url || ''} onChange={(e) => setProfile({ ...profile, linkedin_url: e.target.value })} className="input-clean" />
          </div>
          <div>
            <label className="label-clean">GitHub URL</label>
            <input type="url" value={profile.github_url || ''} onChange={(e) => setProfile({ ...profile, github_url: e.target.value })} className="input-clean" />
          </div>
          <div>
            <label className="label-clean">Portfolio URL</label>
            <input type="url" value={profile.portfolio_url || ''} onChange={(e) => setProfile({ ...profile, portfolio_url: e.target.value })} className="input-clean" />
          </div>
        </div>
      </div>

      {/* Collapsible Optional Free AI Key */}
      <div className="surface-card overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="w-full flex items-center justify-between px-6 py-4 text-left hover:bg-slate-50 transition-colors"
        >
          <div>
            <p className="text-sm font-semibold text-slate-900">Optional: Free AI drafting key</p>
            <p className="text-xs text-slate-500">Connect a free Hugging Face token to upgrade recruiter note drafting</p>
          </div>
          {showAdvanced ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
        </button>
        {showAdvanced && (
          <div className="px-6 pb-5 pt-1 border-t border-slate-100 space-y-2">
            <label className="label-clean">Hugging Face token (stored locally in your browser)</label>
            <input
              type="password"
              value={hfToken}
              onChange={(e) => setHfToken(e.target.value)}
              placeholder="hf_... (optional — leave blank for built-in smart templates)"
              className="input-clean font-mono text-xs"
            />
          </div>
        )}
      </div>
    </form>
  );
}

// Add profile completion indicator\n// TODO: Show percentage complete

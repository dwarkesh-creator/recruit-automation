import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  CloudUpload,
  Plus,
  X,
  Save,
  FileText,
  Trash2,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { candidateAPI } from '../services/api';
import { useApp } from '../context/AppContext';
import { analyzeResumeLocally } from '../services/freeApis';


function resumeFamilyKey(fileName) {
  return String(fileName || 'Resume')
    .replace(/\.(pdf|docx)$/i, '')
    .replace(/(?:[_ -]+(?:tailored|version)(?:[_ -]*\d+)?)$/i, '')
    .replace(/[ _-]+\(\d+\)$/i, '')
    .trim()
    .toLocaleLowerCase();
}

function formatResumeDate(value) {
  if (!value) return 'Date unavailable';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 'Date unavailable' : parsed.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function Profile() {
  const navigate = useNavigate();
  const {
    isDemoMode,
    demoProfile,
    setDemoProfile,
    demoResumes,
    addDemoResume,
    removeResume,
    deleteMyData,
    refreshLiveJobs,
  } = useApp();

  const [profile, setProfile] = useState(demoProfile);
  const [resumes, setResumes] = useState(demoResumes);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [skillInput, setSkillInput] = useState('');
  const [locationInput, setLocationInput] = useState('');
  const [confirmMode, setConfirmMode] = useState(null); // null | 'data' | 'account'
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setProfile(demoProfile);
    setResumes(demoResumes);
  }, [demoProfile, demoResumes]);

  const resumeGroups = [...resumes.reduce((groups, resume) => {
    const key = resumeFamilyKey(resume.file_name);
    const group = groups.get(key) || [];
    group.push(resume);
    groups.set(key, group);
    return groups;
  }, new Map()).entries()].map(([key, versions]) => ({ key, versions: versions.sort((a, b) => new Date(b.uploaded_at || 0) - new Date(a.uploaded_at || 0)) }));

  const localAts = analyzeResumeLocally(
    resumes[0]?.file_name || 'resume.pdf',
    profile.technical_skills || [],
    ['Python', 'React', 'TypeScript', 'Java', 'SQL', 'Docker', 'AWS', 'REST APIs']
  );

  const handleResumeUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');

    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'docx'].includes(ext || '')) {
      setUploadError('Only PDF and DOCX files are allowed.');
      e.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('File must be 10 MB or smaller.');
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      if (isDemoMode) {
        const analysis = analyzeResumeLocally(file.name, profile.technical_skills || [], [
          'Python', 'React', 'SQL', 'Docker', 'AWS', 'TypeScript',
        ]);
        const newResume = {
          id: Date.now(),
          file_name: file.name,
          ats_score: analysis.score,
          uploaded_at: new Date().toISOString(),
          parsed_data: {
            skills: profile.technical_skills || [],
            experience: [],
            projects: [],
          },
        };
        addDemoResume(newResume);
        toast.success(`Uploaded ${file.name} (demo)`);
      } else {
        const res = await candidateAPI.uploadResume(file);
        const saved = res.data;
        addDemoResume(saved);
        const parsedSkills = saved?.parsed_data?.skills || [];
        if (parsedSkills.length > 0) {
          setProfile((prev) => {
            const seen = new Set((prev.technical_skills || []).map((s) => s.toLowerCase()));
            const merged = [...(prev.technical_skills || [])];
            for (const s of parsedSkills) {
              if (!seen.has(s.toLowerCase())) {
                seen.add(s.toLowerCase());
                merged.push(s);
              }
            }
            return { ...prev, technical_skills: merged };
          });
        }
        toast.success(`Encrypted & parsed ${saved.file_name}`);
      }
    } catch (err) {
      setUploadError(err.response?.data?.detail || 'Could not upload resume. Check file type and size.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteResume = async (resumeId) => {
    try {
      await removeResume(resumeId);
      toast.success('Resume deleted');
    } catch {
      toast.error('Could not delete resume');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload = {
        degree: profile.degree || null,
        specialization: profile.specialization || null,
        cgpa: profile.cgpa !== '' && profile.cgpa !== null && profile.cgpa !== undefined ? Number(profile.cgpa) : null,
        graduation_year:
          profile.graduation_year !== '' && profile.graduation_year !== null && profile.graduation_year !== undefined
            ? Number(profile.graduation_year)
            : null,
        technical_skills: profile.technical_skills || [],
        preferences: profile.preferences || {},
        onboarding_completed: true,
      };
      if (!isDemoMode) {
        const res = await candidateAPI.createProfile(payload);
        setDemoProfile(res.data);
      } else {
        setDemoProfile({ ...profile, ...payload });
      }
      refreshLiveJobs(payload.technical_skills);
      toast.success('Profile saved');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not save profile');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmMode) return;
    const wipeAccount = confirmMode === 'account';
    setDeleting(true);
    try {
      await deleteMyData({ deleteAccount: wipeAccount });
      toast.success(wipeAccount ? 'Account & all data deleted' : 'All personal data deleted');
      setConfirmMode(null);
      if (wipeAccount) {
        navigate('/login', { replace: true });
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not delete data');
    } finally {
      setDeleting(false);
    }
  };

  const addSkill = () => {
    const val = skillInput.trim();
    if (!val) return;
    const current = profile.technical_skills || [];
    if (!current.some((s) => s.toLowerCase() === val.toLowerCase())) {
      setProfile({ ...profile, technical_skills: [...current, val] });
    }
    setSkillInput('');
  };

  const addLocation = () => {
    const val = locationInput.trim();
    if (!val) return;
    const locs = profile.preferences?.locations || [];
    if (!locs.some((l) => l.toLowerCase() === val.toLowerCase())) {
      setProfile({
        ...profile,
        preferences: { ...profile.preferences, locations: [...locs, val] },
      });
    }
    setLocationInput('');
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto w-full max-w-5xl min-w-0 space-y-7">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-display text-2xl sm:text-3xl font-bold theme-text-primary">Profile</h1>
            {isDemoMode && <span className="badge-demo">Demo</span>}
          </div>
          <p className="text-xs sm:text-sm theme-text-secondary mt-0.5">
            Your profile, skills, and resume versions
          </p>
        </div>

        <button type="submit" disabled={loading} className="btn-primary shrink-0">
          <Save className="h-4 w-4" />
          {loading ? 'Saving...' : 'Save'}
        </button>
      </div>

      {/* 1. Resume Upload (Encrypted at rest) */}
      <section className="border-b border-line py-5 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h2 className="font-display text-base font-bold theme-text-primary">Resume</h2>
            <p className="text-xs theme-text-secondary flex items-center gap-1 mt-0.5">
              <ShieldCheck className="h-3.5 w-3.5 theme-text-secondary" />
              PDF or DOCX, up to 10 MB · Stored encrypted
            </p>
          </div>
          {resumes.length > 0 && typeof resumes[0]?.ats_score === 'number' && (
            <span className="font-mono text-xs theme-text-secondary">Latest ATS score {Math.round(resumes[0].ats_score)}/100</span>
          )}
        </div>

        <label className="block cursor-pointer rounded-xl theme-bg-hover p-5 text-center transition-colors theme-hover">
          <CloudUpload className="mx-auto h-6 w-6 theme-text-secondary" />
          <p className="mt-2 text-sm font-medium theme-text-primary">
            {uploading ? 'Encrypting & parsing...' : 'Tap to upload resume'}
          </p>
          <input
            id="profile-resume-input"
            type="file"
            accept=".pdf,.docx"
            disabled={uploading}
            onChange={handleResumeUpload}
            className="hidden"
          />
        </label>

        {uploadError && (
          <div role="alert" className="rounded-xl border border-line theme-bg-raised px-3.5 py-2.5 text-xs theme-text-secondary">
            {uploadError}
          </div>
        )}

        {resumeGroups.length > 0 && (
          <div className="space-y-5">
            {resumeGroups.map(({ key, versions }) => (
              <section key={key} aria-label={`${versions.length} resume version${versions.length === 1 ? '' : 's'}`} className="space-y-3">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="min-w-0 truncate text-sm font-semibold theme-text-primary">{versions[0]?.file_name?.replace(/(?:[_ -]+(?:tailored|version)(?:[_ -]*\d+)?)?(\.(?:pdf|docx))$/i, '') || 'Resume'}</h3>
                  <span className="shrink-0 text-xs theme-text-secondary">{versions.length} version{versions.length === 1 ? '' : 's'}</span>
                </div>
                {versions.map((r) => {
                  const target = r.parsed_data?.target_job || {};
                  const targetLabel = [target.title, target.company_name].filter(Boolean).join(' / ') || 'Base resume';
                  return (
                    <div key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line py-3 text-sm min-w-0">
                      <div className="flex min-w-0 flex-1 items-start gap-2">
                        <FileText className="mt-0.5 h-4 w-4 shrink-0 theme-text-secondary" />
                        <div className="min-w-0">
                          <p className="truncate theme-text-primary">{r.file_name}</p>
                          <p className="mt-1 text-xs theme-text-secondary">{formatResumeDate(r.uploaded_at)} | Target: {targetLabel}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        {typeof r.ats_score === 'number' && <span className="font-mono text-xs theme-text-secondary">{Math.round(r.ats_score)}/100</span>}
                        <button type="button" aria-label={`Delete ${r.file_name}`} onClick={() => handleDeleteResume(r.id)} className="p-1 theme-text-secondary theme-text-hover">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </section>
            ))}
          </div>
        )}
      </section>

      {/* 2. Education */}
      <section className="border-b border-line py-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold theme-text-primary">Education</h2>
          <p className="text-xs theme-text-secondary">Degree, branch, graduation year, and CGPA</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="edu-degree" className="label-clean">Degree</label>
            <input
              id="edu-degree"
              type="text"
              value={profile.degree || ''}
              onChange={(e) => setProfile({ ...profile, degree: e.target.value })}
              placeholder="e.g. B.Tech"
              className="input-clean"
            />
          </div>
          <div>
            <label htmlFor="edu-branch" className="label-clean">Branch</label>
            <input
              id="edu-branch"
              type="text"
              value={profile.specialization || ''}
              onChange={(e) => setProfile({ ...profile, specialization: e.target.value })}
              placeholder="e.g. Computer Science"
              className="input-clean"
            />
          </div>
          <div>
            <label htmlFor="edu-year" className="label-clean">Graduation year</label>
            <input
              id="edu-year"
              type="number"
              value={profile.graduation_year ?? ''}
              onChange={(e) =>
                setProfile({
                  ...profile,
                  graduation_year: e.target.value === '' ? '' : parseInt(e.target.value, 10),
                })
              }
              placeholder="e.g. 2026"
              className="input-clean"
            />
          </div>
          <div>
            <label htmlFor="edu-cgpa" className="label-clean">CGPA</label>
            <input
              id="edu-cgpa"
              type="number"
              step="0.01"
              min="0"
              max="10"
              value={profile.cgpa ?? ''}
              onChange={(e) =>
                setProfile({
                  ...profile,
                  cgpa: e.target.value === '' ? '' : parseFloat(e.target.value),
                })
              }
              placeholder="e.g. 8.5"
              className="input-clean"
            />
          </div>
        </div>
      </section>

      {/* 3. Skills */}
      <section className="border-b border-line py-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold theme-text-primary">Skills</h2>
          <p className="text-xs theme-text-secondary">Match scores on Discover use only these verified skills</p>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={skillInput}
            onChange={(e) => setSkillInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSkill())}
            placeholder="Add a skill (e.g. React, Python, SQL)"
            className="input-clean flex-1 min-w-0"
          />
          <button type="button" onClick={addSkill} className="btn-secondary px-4 shrink-0">
            <Plus className="h-4 w-4" /> Add
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {(profile.technical_skills || []).length === 0 ? (
            <p className="text-xs theme-text-secondary">
              No skills added yet. Add skills to unlock match scores on live jobs.
            </p>
          ) : (
            (profile.technical_skills || []).map((skill, idx) => (
              <span
                key={`${skill}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-full theme-bg-raised border border-line px-3 py-1 text-xs font-medium theme-text-primary"
              >
                {skill}
                <button
                  type="button"
                  aria-label={`Remove ${skill}`}
                  onClick={() =>
                    setProfile({
                      ...profile,
                      technical_skills: profile.technical_skills.filter((_, i) => i !== idx),
                    })
                  }
                  className="theme-text-secondary theme-text-hover"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))
          )}
        </div>

        {localAts.missing.length > 0 && isDemoMode && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-xs theme-text-secondary mr-1">Add quickly:</span>
            {localAts.missing.map((kw) => (
              <button
                key={kw}
                type="button"
                onClick={() =>
                  setProfile({
                    ...profile,
                    technical_skills: [...(profile.technical_skills || []), kw],
                  })
                }
                className="rounded-full theme-bg-surface border border-line hover:border-line-strong theme-text-hover px-2.5 py-0.5 text-xs theme-text-secondary transition-colors"
              >
                + {kw}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 4. Preferences */}
      <section className="border-b border-line py-5 space-y-4">
        <h2 className="font-display text-base font-bold theme-text-primary">Preferences</h2>

        <div className="space-y-2.5">
          <label htmlFor="pref-loc" className="label-clean">Preferred locations</label>
          <div className="flex gap-2">
            <input
              id="pref-loc"
              type="text"
              value={locationInput}
              onChange={(e) => setLocationInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addLocation())}
              placeholder="Bangalore, Hyderabad, Remote..."
              className="input-clean flex-1 min-w-0"
            />
            <button type="button" onClick={addLocation} className="btn-secondary px-4 shrink-0">
              Add
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(profile.preferences?.locations || []).map((loc, idx) => (
              <span key={`${loc}-${idx}`} className="badge-neutral">
                {loc}
                <button
                  type="button"
                  aria-label={`Remove ${loc}`}
                  onClick={() =>
                    setProfile({
                      ...profile,
                      preferences: {
                        ...profile.preferences,
                        locations: profile.preferences.locations.filter((_, i) => i !== idx),
                      },
                    })
                  }
                  className="theme-text-secondary theme-text-hover ml-1"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div>
            <label htmlFor="pref-min" className="label-clean">
              Min package: ₹{((profile.preferences?.min_package || 400000) / 100000).toFixed(1)}L / yr
            </label>
            <input
              id="pref-min"
              type="range"
              min={200000}
              max={2000000}
              step={50000}
              value={profile.preferences?.min_package || 400000}
              onChange={(e) =>
                setProfile({
                  ...profile,
                  preferences: { ...profile.preferences, min_package: Number(e.target.value) },
                })
              }
              className="w-full accent-accent"
            />
          </div>
          <div>
            <label htmlFor="pref-max" className="label-clean">
              Max package: ₹{((profile.preferences?.max_package || 1000000) / 100000).toFixed(1)}L / yr
            </label>
            <input
              id="pref-max"
              type="range"
              min={300000}
              max={3500000}
              step={50000}
              value={profile.preferences?.max_package || 1000000}
              onChange={(e) =>
                setProfile({
                  ...profile,
                  preferences: { ...profile.preferences, max_package: Number(e.target.value) },
                })
              }
              className="w-full accent-accent"
            />
          </div>
        </div>
      </section>

      {/* 5. Privacy & Delete My Data */}
      <section className="border-t border-line py-5 space-y-4">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 theme-text-secondary shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-base font-bold theme-text-primary">Privacy &amp; data</h2>
            <p className="text-xs theme-text-secondary mt-0.5">
              Permanently erase your encrypted resumes, parsed text, skills, saved jobs, and swipe history.
            </p>
          </div>
        </div>

        {!confirmMode ? (
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setConfirmMode('data')}
              className="btn-secondary px-4 py-2 text-xs"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete my data
            </button>
            {!isDemoMode && (
              <button
                type="button"
                onClick={() => setConfirmMode('account')}
                className="btn-secondary py-2 px-4 text-xs"
              >
                Delete account
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-line theme-bg-raised p-4 space-y-3">
            <p className="text-xs theme-text-primary leading-relaxed">
              {confirmMode === 'account'
                ? 'This permanently deletes your login account, encrypted resumes, and all saved data. This cannot be undone.'
                : 'This permanently deletes your encrypted resumes, profile details, saved jobs, and swipe history. This cannot be undone.'}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmMode(null)}
                disabled={deleting}
                className="btn-secondary py-2 px-4 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="btn-secondary px-4 py-2 text-xs"
              >
                {deleting ? 'Deleting...' : 'Confirm delete'}
              </button>
            </div>
          </div>
        )}
      </section>
    </form>
  );
}

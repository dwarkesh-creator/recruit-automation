import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  CloudUpload,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Plus,
  X,
  FileText,
  GraduationCap,
  Wrench,
  ShieldCheck,
} from 'lucide-react';
import { candidateAPI } from '../services/api';
import { useApp } from '../context/AppContext';

const STEPS = [
  { id: 1, label: 'Resume', icon: FileText },
  { id: 2, label: 'Education', icon: GraduationCap },
  { id: 3, label: 'Skills', icon: Wrench },
];

export default function Onboarding() {
  const navigate = useNavigate();
  const { demoProfile, setDemoProfile, refreshUserData, refreshLiveJobs, isDemoMode } = useApp();

  const [step, setStep] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadedResume, setUploadedResume] = useState(null);

  const [education, setEducation] = useState({
    degree: demoProfile.degree || '',
    specialization: demoProfile.specialization || '',
    graduation_year: demoProfile.graduation_year ?? '',
    cgpa: demoProfile.cgpa ?? '',
  });
  const [skills, setSkills] = useState(Array.isArray(demoProfile.technical_skills) ? demoProfile.technical_skills : []);
  const [skillInput, setSkillInput] = useState('');

  const handleResumeChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');

    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'docx'].includes(ext || '')) {
      setUploadError('Only PDF and DOCX files are allowed.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('File must be 10 MB or smaller.');
      return;
    }

    setUploading(true);
    try {
      const res = await candidateAPI.uploadResume(file);
      const data = res.data;
      setUploadedResume(data);

      const parsed = data.parsed_data || {};
      const hints = parsed.education_hints || {};
      setEducation((prev) => ({
        degree: prev.degree || hints.degree || '',
        specialization: prev.specialization || hints.specialization || '',
        graduation_year: prev.graduation_year || hints.graduation_year || '',
        cgpa: prev.cgpa || hints.cgpa || '',
      }));

      if (Array.isArray(parsed.skills) && parsed.skills.length > 0) {
        setSkills((prev) => {
          const seen = new Set(prev.map((s) => s.toLowerCase()));
          const merged = [...prev];
          for (const s of parsed.skills) {
            if (s && !seen.has(s.toLowerCase())) {
              seen.add(s.toLowerCase());
              merged.push(s);
            }
          }
          return merged;
        });
      }
      toast.success(`Resume encrypted & parsed (${(parsed.skills || []).length} skills found)`);
      setStep(2);
    } catch (err) {
      setUploadError(err.response?.data?.detail || 'Could not upload resume. Check file type and try again.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const addSkill = () => {
    const clean = skillInput.trim();
    if (!clean) return;
    if (!skills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setSkills([...skills, clean]);
    }
    setSkillInput('');
  };

  const finishOnboarding = async () => {
    setSaving(true);
    try {
      const payload = {
        degree: education.degree.trim() || null,
        specialization: education.specialization.trim() || null,
        graduation_year: education.graduation_year !== '' ? Number(education.graduation_year) : null,
        cgpa: education.cgpa !== '' ? Number(education.cgpa) : null,
        technical_skills: skills,
        onboarding_completed: true,
      };
      if (!isDemoMode) {
        const res = await candidateAPI.createProfile(payload);
        setDemoProfile(res.data);
        await refreshUserData();
      } else {
        setDemoProfile({ ...demoProfile, ...payload });
      }
      await refreshLiveJobs(skills);
      toast.success('Profile ready — here are your matches!');
      navigate('/swipe', { replace: true });
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not save onboarding profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D0502] text-[#F8EFEA] flex flex-col justify-center px-4 py-10 overflow-x-hidden">
      <div className="mx-auto w-full max-w-lg space-y-6">
        {/* Heading */}
        <div className="text-center space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Set up your profile
          </h1>
          <p className="text-xs sm:text-sm text-[#CBB6A9]">
            Used strictly to score real jobs and tailor your resume truthfully.
          </p>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-3 gap-2">
          {STEPS.map(({ id, label, icon: Icon }) => {
            const active = step === id;
            const done = step > id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setStep(id)}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#F95B1C]/60 bg-[#F95B1C]/15 text-[#FDBA74]'
                    : done
                    ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-line bg-[#180D08] text-[#9E877A]'
                }`}
              >
                {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Step Card */}
        <div className="surface-card p-6 space-y-5">
          <AnimatePresence mode="wait" initial={false}>
            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="space-y-5"
              >
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F8EFEA]">Upload your resume</h2>
                  <p className="text-xs text-[#CBB6A9] mt-0.5">
                    PDF or DOCX up to 10 MB. Stored encrypted and deletable anytime.
                  </p>
                </div>

                <label className="block cursor-pointer rounded-2xl border-2 border-dashed border-line hover:border-[#F95B1C] hover:bg-[#F95B1C]/5 p-7 text-center transition-colors">
                  <CloudUpload className="mx-auto h-7 w-7 text-[#FB923C]" />
                  <p className="mt-2.5 text-sm font-semibold text-[#F8EFEA]">
                    {uploading ? 'Encrypting & parsing...' : 'Tap to choose PDF or DOCX'}
                  </p>
                  <p className="mt-1 text-xs text-[#9E877A]">
                    We extract skills and education hints so you can review them.
                  </p>
                  <input
                    id="onboarding-resume-input"
                    type="file"
                    accept=".pdf,.docx"
                    disabled={uploading}
                    onChange={handleResumeChange}
                    className="hidden"
                  />
                </label>

                {uploadError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-400/35 bg-rose-500/12 px-3.5 py-2.5 text-xs text-rose-200"
                  >
                    {uploadError}
                  </div>
                )}

                {uploadedResume && (
                  <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center justify-between gap-2">
                    <span className="truncate">{uploadedResume.file_name}</span>
                    <span className="font-mono shrink-0">Encrypted ✓</span>
                  </div>
                )}

                <div className="flex items-center gap-2 text-[11px] text-[#9E877A]">
                  <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Files are encrypted at rest and never shared or auto-submitted.</span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="btn-secondary flex-1 py-3"
                  >
                    Skip resume for now
                  </button>
                  {uploadedResume && (
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="btn-primary flex-1 py-3"
                    >
                      Continue <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="space-y-4"
              >
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F8EFEA]">Education details</h2>
                  <p className="text-xs text-[#CBB6A9] mt-0.5">
                    {uploadedResume
                      ? 'Confirm what we found in your resume or enter missing fields.'
                      : 'Enter your academic details manually. You can upload a resume later in Profile.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="ob-degree" className="label-clean">Degree</label>
                    <input
                      id="ob-degree"
                      type="text"
                      value={education.degree}
                      onChange={(e) => setEducation({ ...education, degree: e.target.value })}
                      placeholder="e.g. B.Tech"
                      className="input-clean"
                    />
                  </div>
                  <div>
                    <label htmlFor="ob-branch" className="label-clean">Branch</label>
                    <input
                      id="ob-branch"
                      type="text"
                      value={education.specialization}
                      onChange={(e) => setEducation({ ...education, specialization: e.target.value })}
                      placeholder="e.g. Computer Science"
                      className="input-clean"
                    />
                  </div>
                  <div>
                    <label htmlFor="ob-year" className="label-clean">Graduation year</label>
                    <input
                      id="ob-year"
                      type="number"
                      min="2000"
                      max="2035"
                      value={education.graduation_year}
                      onChange={(e) => setEducation({ ...education, graduation_year: e.target.value })}
                      placeholder="e.g. 2026"
                      className="input-clean"
                    />
                  </div>
                  <div>
                    <label htmlFor="ob-cgpa" className="label-clean">CGPA</label>
                    <input
                      id="ob-cgpa"
                      type="number"
                      step="0.01"
                      min="0"
                      max="10"
                      value={education.cgpa}
                      onChange={(e) => setEducation({ ...education, cgpa: e.target.value })}
                      placeholder="e.g. 8.4"
                      className="input-clean"
                    />
                  </div>
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button type="button" onClick={() => setStep(1)} className="btn-secondary flex-1 py-3">
                    <ArrowLeft className="h-4 w-4" /> Back
                  </button>
                  <button type="button" onClick={() => setStep(3)} className="btn-primary flex-1 py-3">
                    Next: Skills <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="space-y-4"
              >
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F8EFEA]">Review your skills</h2>
                  <p className="text-xs text-[#CBB6A9] mt-0.5">
                    Add or remove skills so every job match score stays accurate.
                  </p>
                </div>

                <div className="flex gap-2">
                  <input
                    id="ob-skill-input"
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

                <div className="flex flex-wrap gap-2 min-h-[48px]">
                  {skills.length === 0 ? (
                    <p className="text-xs text-[#9E877A]">
                      No skills listed yet. Without skills, match scores stay hidden on live jobs.
                    </p>
                  ) : (
                    skills.map((skill, idx) => (
                      <span
                        key={`${skill}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#21120B] border border-line px-3 py-1 text-xs font-medium text-[#F8EFEA]"
                      >
                        {skill}
                        <button
                          type="button"
                          aria-label={`Remove ${skill}`}
                          onClick={() => setSkills(skills.filter((_, i) => i !== idx))}
                          className="text-[#9E877A] hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))
                  )}
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button type="button" onClick={() => setStep(2)} className="btn-secondary flex-1 py-3">
                    <ArrowLeft className="h-4 w-4" /> Back
                  </button>
                  <button
                    type="button"
                    onClick={finishOnboarding}
                    disabled={saving}
                    className="btn-primary flex-1 py-3"
                  >
                    {saving ? 'Saving...' : 'Finish & Discover'}
                    {!saving && <ArrowRight className="h-4 w-4" />}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

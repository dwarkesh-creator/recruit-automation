import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  X,
  ExternalLink,
  Copy,
  Check,
  Mail,
  Linkedin,
  FileText,
  Upload,
  Download,
  ShieldCheck,
  UserX,
} from 'lucide-react';
import { candidateAPI } from '../services/api';
import { useApp } from '../context/AppContext';
import {
  buildOutreachDrafts,
  buildLocalTailoredResume,
  extractRecruiterContactFromPost,
} from '../utils/matching';

function CopyBtn({ text, label = 'Copy' }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success('Copied to clipboard');
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error('Copy failed — select text manually');
    }
  };
  return (
    <button type="button" onClick={handleCopy} className="btn-secondary py-1.5 px-3 text-xs shrink-0">
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? 'Copied' : label}
    </button>
  );
}

export default function PrepareDrawer({ open, onClose, jobData, isApplied = false, onMarkApplied }) {
  const { isDemoMode, demoProfile, demoResumes } = useApp();
  const [activeTab, setActiveTab] = useState('resume'); // resume | email | linkedin
  const [loading, setLoading] = useState(false);
  const [tailorResult, setTailorResult] = useState(null);

  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [liShort, setLiShort] = useState('');
  const [liMessage, setLiMessage] = useState('');

  const job = jobData || {};
  const postContact =
    job.recruiter_contact ||
    extractRecruiterContactFromPost(job.full_description || job.description || '', job.recruiter_email);

  useEffect(() => {
    if (!open || !job.title) return;
    setActiveTab('resume');

    const baseDrafts = buildOutreachDrafts(demoProfile, job);
    setEmailSubject(baseDrafts.email_subject);
    setEmailBody(baseDrafts.email_body);
    setLiShort(baseDrafts.linkedin_short);
    setLiMessage(baseDrafts.linkedin_message);

    if (isDemoMode) {
      const local = buildLocalTailoredResume(demoProfile, demoResumes[0] || null, job);
      setTailorResult(local);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const res = await candidateAPI.tailorResume({
          company_name: job.company_name || '',
          title: job.title || '',
          required_skills: job.required_skills || [],
          preferred_skills: job.preferred_skills || [],
          description: job.description || '',
          full_description: job.full_description || job.description || '',
          recruiter_email: job.recruiter_email || null,
          application_url: job.application_url || null,
        });
        if (cancelled) return;
        setTailorResult(res.data);
        if (res.data?.drafts) {
          setEmailSubject(res.data.drafts.email_subject);
          setEmailBody(res.data.drafts.email_body);
          setLiShort(res.data.drafts.linkedin_short);
          setLiMessage(res.data.drafts.linkedin_message);
        }
      } catch {
        if (!cancelled) {
          setTailorResult({
            has_resume: false,
            message: 'Upload a PDF or DOCX resume in Profile to unlock tailored resumes.',
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, job.application_url, job.title, isDemoMode, demoResumes.length]);

  const handleDownloadTxt = () => {
    if (!tailorResult?.plain_text) return;
    const blob = new Blob([tailorResult.plain_text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeCo = String(job.company_name || 'role').replace(/[^a-z0-9]+/gi, '_').toLowerCase();
    a.download = `tailored_resume_${safeCo}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const mailtoHref = postContact?.email
    ? `mailto:${encodeURIComponent(postContact.email)}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`
    : null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0D0502]/80 backdrop-blur-sm p-0 sm:p-4"
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="w-full sm:max-w-xl max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[#180D08] border border-line shadow-float overflow-hidden"
          >
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-line flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#FB923C]">
                  Saved — nothing sent automatically
                </p>
                <h2 className="font-display text-lg font-bold text-[#F8EFEA] truncate mt-0.5">
                  {job.title}
                </h2>
                <p className="text-xs text-[#CBB6A9] truncate">{job.company_name}</p>
              </div>
              <button
                type="button"
                aria-label="Close prepare panel"
                onClick={onClose}
                className="rounded-lg p-1.5 text-[#9E877A] hover:bg-[#2A170E] hover:text-white shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Official Apply Link + Mark Applied */}
              <div className="flex flex-wrap gap-2">
                {job.application_url && (
                  <a
                    href={job.application_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-primary flex-1 min-w-[160px] py-2.5 text-xs sm:text-sm"
                  >
                    Open official apply link <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                {onMarkApplied && (
                  <button
                    type="button"
                    onClick={onMarkApplied}
                    className={`flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold border transition-colors ${
                      isApplied
                        ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                        : 'border-line bg-[#21120B] text-[#F8EFEA] hover:border-line-strong'
                    }`}
                  >
                    <Check className="h-4 w-4" />
                    {isApplied ? 'Applied' : 'Mark Applied'}
                  </button>
                )}
              </div>

              {/* Recruiter Contact (ONLY if provided by job post itself) */}
              <div className="rounded-xl bg-[#130905] border border-line px-3.5 py-3 text-xs">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#9E877A] mb-1">
                  Recruiter contact from this post
                </p>
                {postContact ? (
                  <div className="flex flex-wrap items-center gap-3 text-[#F8EFEA]">
                    {postContact.email && (
                      <span className="inline-flex items-center gap-1.5 break-all">
                        <Mail className="h-3.5 w-3.5 text-[#FB923C] shrink-0" />
                        {postContact.email}
                      </span>
                    )}
                    {postContact.linkedin && (
                      <a
                        href={postContact.linkedin}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#FB923C] hover:underline"
                      >
                        <Linkedin className="h-3.5 w-3.5" /> LinkedIn profile
                      </a>
                    )}
                  </div>
                ) : (
                  <p className="inline-flex items-center gap-1.5 text-[#CBB6A9]">
                    <UserX className="h-3.5 w-3.5 text-[#9E877A]" />
                    No recruiter contact listed in this job post. (We never guess or scrape.)
                  </p>
                )}
              </div>

              {/* Section Tabs */}
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#130905] border border-line p-1">
                {[
                  { id: 'resume', label: 'Resume', icon: FileText },
                  { id: 'email', label: 'Email Draft', icon: Mail },
                  { id: 'linkedin', label: 'LinkedIn', icon: Linkedin },
                ].map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-medium transition-colors ${
                      activeTab === id
                        ? 'bg-[#F95B1C] text-white'
                        : 'text-[#CBB6A9] hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>

              {/* Tab Content */}
              {activeTab === 'resume' && (
                <div className="space-y-3">
                  {loading ? (
                    <div className="rounded-xl bg-[#130905] border border-line p-6 text-center text-xs text-[#CBB6A9]">
                      Preparing your truthful resume reorder...
                    </div>
                  ) : !tailorResult?.has_resume ? (
                    <div className="rounded-xl bg-[#130905] border border-dashed border-line p-6 text-center space-y-3">
                      <Upload className="mx-auto h-6 w-6 text-[#FB923C]" />
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#F8EFEA]">
                          Upload a resume to unlock tailoring
                        </p>
                        <p className="text-xs text-[#CBB6A9]">
                          Without an uploaded PDF or DOCX, we won’t generate or invent resume text.
                        </p>
                      </div>
                      <Link to="/profile" onClick={onClose} className="btn-primary inline-flex text-xs py-2">
                        Go to Profile to upload
                      </Link>
                    </div>
                  ) : (
                    <>
                      <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200 flex items-start gap-2">
                        <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{tailorResult.truth_guarantee}</span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-[#CBB6A9]">
                          {(tailorResult.matched_skills || []).length} matched skill{(tailorResult.matched_skills || []).length === 1 ? '' : 's'} prioritized first
                        </span>
                        <div className="flex gap-2">
                          <CopyBtn text={tailorResult.plain_text} />
                          <button
                            type="button"
                            onClick={handleDownloadTxt}
                            className="btn-secondary py-1.5 px-3 text-xs"
                          >
                            <Download className="h-3.5 w-3.5" /> .txt
                          </button>
                        </div>
                      </div>

                      <pre className="rounded-xl bg-[#110805] border border-line p-4 text-xs text-[#F8EFEA] whitespace-pre-wrap font-mono leading-relaxed max-h-64 overflow-y-auto">
                        {tailorResult.plain_text}
                      </pre>
                    </>
                  )}
                </div>
              )}

              {activeTab === 'email' && (
                <div className="space-y-3">
                  <div>
                    <label htmlFor="draft-subject" className="label-clean">Subject</label>
                    <input
                      id="draft-subject"
                      type="text"
                      value={emailSubject}
                      onChange={(e) => setEmailSubject(e.target.value)}
                      className="input-clean text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="draft-body" className="label-clean">Editable email draft</label>
                    <textarea
                      id="draft-body"
                      rows={8}
                      value={emailBody}
                      onChange={(e) => setEmailBody(e.target.value)}
                      className="input-clean text-xs leading-relaxed resize-y"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <CopyBtn text={`Subject: ${emailSubject}\n\n${emailBody}`} label="Copy email" />
                    {mailtoHref && (
                      <a href={mailtoHref} className="btn-secondary py-1.5 px-3 text-xs">
                        <Mail className="h-3.5 w-3.5" /> Open in mail app
                      </a>
                    )}
                  </div>
                  <p className="text-[11px] text-[#9E877A]">
                    Draft only — RecruitOS never sends emails for you.
                  </p>
                </div>
              )}

              {activeTab === 'linkedin' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="draft-li-short" className="label-clean mb-0">
                        Connection note ({liShort.length}/300)
                      </label>
                      <CopyBtn text={liShort} />
                    </div>
                    <textarea
                      id="draft-li-short"
                      rows={3}
                      maxLength={300}
                      value={liShort}
                      onChange={(e) => setLiShort(e.target.value)}
                      className="input-clean text-xs leading-relaxed resize-none"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="draft-li-long" className="label-clean mb-0">
                        Follow-up message
                      </label>
                      <CopyBtn text={liMessage} />
                    </div>
                    <textarea
                      id="draft-li-long"
                      rows={6}
                      value={liMessage}
                      onChange={(e) => setLiMessage(e.target.value)}
                      className="input-clean text-xs leading-relaxed resize-y"
                    />
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

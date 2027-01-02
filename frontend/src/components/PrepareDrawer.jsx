import { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  ExternalLink,
  Copy,
  Check,
  Mail,
  Linkedin,
  Upload,
  Download,
  UserX,
} from 'lucide-react';
import { candidateAPI, emailAPI, savedJobsAPI } from '../services/api';
import { useApp, normalizeJobKey } from '../context/AppContext';
import CompanyAvatar from './shared/CompanyAvatar';
import SideDrawer from './shared/SideDrawer';
import FormattedResumePreview from './shared/FormattedResumePreview';
import Button from './ui/Button';
import {
  GEMINI_CONSENT_TEXT,
  getGeminiConsent,
  setGeminiConsentStorage,
} from '../lib/geminiConsent';
import { Input, Textarea } from './ui/Input';
import Select from './ui/Select';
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
    <Button type="button" variant="outline" size="sm" onClick={handleCopy} className="shrink-0">
      {copied ? <Check className="size-3.5 text-[#0A6C55]" /> : <Copy className="size-3.5" />}
      {copied ? 'Copied' : label}
    </Button>
  );
}

function readableSectionTitle(title) {
  const value = String(title || '').toLocaleLowerCase();
  return value ? value[0].toLocaleUpperCase() + value.slice(1) : 'Section';
}

function normalizeCompareText(value = '') {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function extractStructureChanges(original, tailored) {
  if (!original || !tailored) return [];
  const beforeSections = new Map(
    (original.sections || []).map((section) => [section.title, section.items || []])
  );
  const changes = [];
  for (const section of tailored.sections || []) {
    const oldItems = beforeSections.get(section.title) || [];
    const newItems = section.items || [];
    for (let idx = 0; idx < newItems.length; idx += 1) {
      const oldItem = oldItems[idx];
      const newItem = newItems[idx];
      if (!oldItem || !newItem) continue;
      if (oldItem.kind === 'row') {
        const beforeText = `${oldItem.left}: ${oldItem.right}`;
        const afterText = `${newItem.left}: ${newItem.right}`;
        if (normalizeCompareText(oldItem.right) !== normalizeCompareText(newItem.right)) {
          changes.push({
            id: `${section.title}:${idx}`,
            sectionTitle: section.title,
            itemIndex: idx,
            before: beforeText,
            after: afterText,
          });
        }
      } else if (normalizeCompareText(oldItem.text) !== normalizeCompareText(newItem.text)) {
        changes.push({
          id: `${section.title}:${idx}`,
          sectionTitle: section.title,
          itemIndex: idx,
          before: oldItem.text || '',
          after: newItem.text || '',
        });
      }
    }
  }
  return changes;
}

function mergeAcceptedStructure(original, tailored, decisions = {}) {
  if (!original || !tailored) return original || tailored || null;
  const oldSections = new Map(
    (original.sections || []).map((section) => [section.title, section.items || []])
  );
  return {
    ...original,
    sections: (tailored.sections || []).map((section) => {
      const oldItems = oldSections.get(section.title) || [];
      return {
        ...section,
        items: (section.items || []).map((newItem, idx) => {
          const id = `${section.title}:${idx}`;
          if (decisions[id] === 'reject' && oldItems[idx]) {
            return oldItems[idx];
          }
          return newItem;
        }),
      };
    }),
  };
}

function computeResumeDiffLines(originalText = '', nextText = '') {
  const originalLines = new Set(
    String(originalText || '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
  );
  return String(nextText || '')
    .split(/\r?\n/)
    .map((text, index) => {
      const trimmed = text.trim();
      const changed = Boolean(trimmed) && !originalLines.has(trimmed);
      return { id: `${index}-${trimmed.slice(0, 12)}`, text, changed };
    });
}

function ReadableResumeEditor({ structure, onChange }) {
  if (!structure) {
    return (
      <p className="text-[14px] text-[#5B6662]">
        No extracted details available.
      </p>
    );
  }

  const update = (change) => onChange((current) => ({ ...current, ...change }));
  const updateContact = (index, value) =>
    onChange((current) => ({
      ...current,
      contact_details: (current.contact_details || []).map((contact, contactIndex) =>
        contactIndex === index ? value : contact
      ),
    }));
  const updateLine = (sectionIndex, itemIndex, patch) =>
    onChange((current) => {
      const sections = [...(current.sections || [])];
      const section = { ...sections[sectionIndex], items: [...sections[sectionIndex].items] };
      section.items[itemIndex] = { ...section.items[itemIndex], ...patch };
      sections[sectionIndex] = section;
      return { ...current, sections };
    });
  const addLine = (sectionIndex) =>
    onChange((current) => {
      const sections = [...(current.sections || [])];
      sections[sectionIndex] = {
        ...sections[sectionIndex],
        items: [
          ...(sections[sectionIndex].items || []),
          { kind: 'text', text: '', left: '', right: '', spans: [] },
        ],
      };
      return { ...current, sections };
    });

  return (
    <div className="flex flex-col gap-2.5">
      <details className="rounded-[10px] border border-[#E3E7E5] bg-white">
        <summary className="cursor-pointer select-none px-4 py-3 text-[15px] font-semibold text-[#16201D]">
          Contact details
        </summary>
        <div className="flex flex-col gap-3 border-t border-[#E3E7E5] px-4 py-3.5">
          <div className="flex flex-col gap-1">
            <label htmlFor="resume-verified-name" className="text-[13px] font-medium text-[#5B6662]">
              Name
            </label>
            <Input
              id="resume-verified-name"
              className="font-semibold"
              value={structure.name || ''}
              onChange={(event) => update({ name: event.target.value })}
            />
          </div>
          {(structure.contact_details || []).map((contact, index) => (
            <div key={`contact-${index}`} className="flex flex-col gap-1">
              <label
                htmlFor={`resume-contact-${index}`}
                className="text-[13px] font-medium text-[#5B6662]"
              >
                Contact {index + 1}
              </label>
              <Input
                id={`resume-contact-${index}`}
                value={contact}
                onChange={(event) => updateContact(index, event.target.value)}
              />
            </div>
          ))}
          {structure.headline !== undefined && (
            <div className="flex flex-col gap-1">
              <label
                htmlFor="resume-verified-headline"
                className="text-[13px] font-medium text-[#5B6662]"
              >
                Headline
              </label>
              <Input
                id="resume-verified-headline"
                value={structure.headline || ''}
                onChange={(event) => update({ headline: event.target.value })}
              />
            </div>
          )}
        </div>
      </details>

      {(structure.sections || []).map((section, sectionIndex) => (
        <details
          key={`${section.title}-${sectionIndex}`}
          className="rounded-[10px] border border-[#E3E7E5] bg-white"
        >
          <summary className="cursor-pointer select-none px-4 py-3 text-[15px] font-semibold text-[#16201D]">
            {readableSectionTitle(section.title)}
          </summary>
          <div className="flex flex-col gap-3 border-t border-[#E3E7E5] px-4 py-3.5">
            {(section.items || []).map((item, itemIndex) => (
              <div
                key={`${section.title}-${itemIndex}`}
                className="grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start"
              >
                {item.kind === 'bullet' && (
                  <span aria-hidden="true" className="pt-2 text-[#5B6662]">
                    •
                  </span>
                )}
                {item.kind === 'row' ? (
                  <div className="grid min-w-0 gap-2 sm:col-span-2 sm:grid-cols-2">
                    <Input
                      aria-label={`${readableSectionTitle(section.title)} line ${itemIndex + 1} left`}
                      value={item.left || ''}
                      onChange={(event) => {
                        const left = event.target.value;
                        const separator = section.title === 'TECHNICAL SKILLS' ? ': ' : ' | ';
                        updateLine(sectionIndex, itemIndex, {
                          left,
                          text: `${left}${separator}${item.right || ''}`,
                          spans: [],
                        });
                      }}
                    />
                    <Input
                      aria-label={`${readableSectionTitle(section.title)} line ${itemIndex + 1} right`}
                      value={item.right || ''}
                      onChange={(event) => {
                        const right = event.target.value;
                        const separator = section.title === 'TECHNICAL SKILLS' ? ': ' : ' | ';
                        updateLine(sectionIndex, itemIndex, {
                          right,
                          text: `${item.left || ''}${separator}${right}`,
                          spans: [],
                        });
                      }}
                    />
                  </div>
                ) : (
                  <Textarea
                    aria-label={`${readableSectionTitle(section.title)} line ${itemIndex + 1}`}
                    rows={item.kind === 'bullet' ? 2 : 1}
                    className="min-h-0 resize-y leading-[1.55] sm:col-span-1"
                    value={item.text || ''}
                    onChange={(event) =>
                      updateLine(sectionIndex, itemIndex, { text: event.target.value, spans: [] })
                    }
                  />
                )}
              </div>
            ))}
            {!(section.items || []).length && (
              <div className="flex flex-wrap items-center gap-3 text-[14px] text-[#5B6662]">
                <span>Empty section.</span>
                <button
                  type="button"
                  onClick={() => addLine(sectionIndex)}
                  className="font-medium text-[#0A6C55] hover:underline"
                >
                  Add a line
                </button>
              </div>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}

/**
 * Reusable application preparation workflow used standalone on `/apply`
 * and embedded inside `Applications.jsx` tabs (`embeddedTab="resume" | "email" | "linkedin"`).
 */
export default function PrepareDrawer({
  onClose,
  jobData,
  job: jobProp,
  savedItem = null,
  isApplied = false,
  onMarkApplied,
  embeddedTab = null, // 'resume' | 'email' | 'linkedin' | null
  hideHeader = false,
  hideStepper = false,
  initialStep = 'resume', // 'resume' | 'outreach' | 'apply'
  initialOutreachTab = 'email', // 'email' | 'linkedin'
}) {
  const { isDemoMode, demoProfile, demoResumes } = useApp();
  const [activeStep, setActiveStep] = useState(
    ['resume', 'outreach', 'apply'].includes(initialStep) ? initialStep : 'resume'
  );
  const [outreachTab, setOutreachTab] = useState(
    ['email', 'linkedin'].includes(initialOutreachTab) ? initialOutreachTab : 'email'
  );
  const [liDraftMessage, setLiDraftMessage] = useState('');
  const [detailsDrawerOpen, setDetailsDrawerOpen] = useState(false);
  const [changeDecisions, setChangeDecisions] = useState({});
  const [loading, setLoading] = useState(false);
  const [tailorResult, setTailorResult] = useState(null);
  const [tailorAnalysis, setTailorAnalysis] = useState(null);
  const [baseResume, setBaseResume] = useState(null);
  const [baseUploading, setBaseUploading] = useState(false);
  const [baseUploadError, setBaseUploadError] = useState('');
  const [geminiConsent, setGeminiConsent] = useState(() => getGeminiConsent());
  const [tailorFailed, setTailorFailed] = useState(false);
  const [confirmedKeywords, setConfirmedKeywords] = useState([]);
  const [tailoredResult, setTailoredResult] = useState(null);
  const [tailoredText, setTailoredText] = useState('');
  const [verifiedStructure, setVerifiedStructure] = useState(null);
  const [structureStatus, setStructureStatus] = useState('manual_review');
  const [tailoringBusy, setTailoringBusy] = useState(false);
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [tailoringError, setTailoringError] = useState('');
  const [acceptedResume, setAcceptedResume] = useState(null);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [availableResumes, setAvailableResumes] = useState(demoResumes || []);
  const [contactLoading, setContactLoading] = useState(false);
  const [contactItems, setContactItems] = useState(null);
  const [contactError, setContactError] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [contactSaving, setContactSaving] = useState('');
  const [gmailConnected, setGmailConnected] = useState(false);
  const [gmailStatusLoading, setGmailStatusLoading] = useState(false);
  const [draftSaving, setDraftSaving] = useState(false);
  const [draftMessage, setDraftMessage] = useState('');
  const [sendStatus, setSendStatus] = useState(null);
  const [sendConfirmOpen, setSendConfirmOpen] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [emailSendError, setEmailSendError] = useState('');
  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [resumePreviewUrl, setResumePreviewUrl] = useState('');
  const [resumePreviewError, setResumePreviewError] = useState('');
  const draftOverrideRef = useRef(false);

  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [emailRecipient, setEmailRecipient] = useState('');
  const [liShort, setLiShort] = useState('');
  const [liMessage, setLiMessage] = useState('');

  const job = jobProp || jobData || {};
  const jobKey = savedItem?.job_key || normalizeJobKey(job);
  const pdfResumes = (availableResumes || []).filter(
    (resume) => String(resume.file_type || '').toLowerCase() === 'pdf'
  );
  const selectedResume = pdfResumes.find((resume) => String(resume.id) === String(selectedResumeId));
  const postContact =
    job.recruiter_contact ||
    savedItem?.recruiter_contact ||
    extractRecruiterContactFromPost(job.full_description || job.description || '', job.recruiter_email);
  const apolloSearchHref = String(job.company_name || '').trim()
    ? `https://app.apollo.io/#/people?qKeywords=${encodeURIComponent(String(job.company_name).trim())}`
    : null;

  // Keep local resume list synced without resetting active tab or tailored state
  useEffect(() => {
    if (isDemoMode) {
      setAvailableResumes(demoResumes || []);
    }
  }, [demoResumes, isDemoMode]);

  // Reset workflow state strictly when switching to a different job or auth mode
  useEffect(() => {
    if (!job.title) return;
    setActiveStep(['resume', 'outreach', 'apply'].includes(initialStep) ? initialStep : 'resume');
    setOutreachTab(['email', 'linkedin'].includes(initialOutreachTab) ? initialOutreachTab : 'email');
    setLiDraftMessage('');
    setTailoredResult(null);
    setTailoredText('');
    setChangeDecisions({});
    setVerifiedStructure(null);
    setTailorAnalysis(null);
    setGeminiConsent(getGeminiConsent());
    setTailorFailed(false);
    setConfirmedKeywords([]);
    setTailoringError('');
    setAcceptedResume(null);
    setBaseUploadError('');
    setContactItems(null);
    setContactError('');

    const baseDrafts = buildOutreachDrafts(demoProfile, job);
    setEmailSubject(baseDrafts.email_subject);
    setEmailBody(baseDrafts.email_body);
    setEmailRecipient(
      postContact?.email || job.recruiter_contact?.email || job.recruiter_email || ''
    );
    draftOverrideRef.current = false;
    setSelectedResumeId('');
    setSendStatus(null);
    setSendConfirmOpen(false);
    setEmailSendError('');
    setLiShort(baseDrafts.linkedin_short);
    setLiMessage(baseDrafts.linkedin_message);

    try {
      const savedLi = JSON.parse(
        localStorage.getItem(`recruitos_linkedin_draft_${encodeURIComponent(jobKey)}`) || 'null'
      );
      if (savedLi) {
        if (typeof savedLi.linkedin_short === 'string') setLiShort(savedLi.linkedin_short);
        if (typeof savedLi.linkedin_message === 'string') setLiMessage(savedLi.linkedin_message);
      }
    } catch {
      // Ignore invalid local LinkedIn draft.
    }

    if (isDemoMode) {
      const local = buildLocalTailoredResume(demoProfile, demoResumes[0] || null, job);
      setTailorResult(local);
      setBaseResume(null);
      setAvailableResumes(demoResumes || []);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const jobPayload = {
          company_name: job.company_name || '',
          title: job.title || '',
          required_skills: job.required_skills || [],
          preferred_skills: job.preferred_skills || [],
          description: job.description || '',
          full_description: job.full_description || job.description || '',
          recruiter_email: job.recruiter_email || null,
          application_url: job.application_url || null,
        };
        const [baseResponse, resumeResponse] = await Promise.all([
          candidateAPI.getBaseResume(),
          candidateAPI.getResumes(),
        ]);
        if (cancelled) return;
        const base = baseResponse.data?.resume || null;
        setBaseResume(base);
        setAvailableResumes(Array.isArray(resumeResponse.data) ? resumeResponse.data : []);
        if (!base) {
          setTailorResult({
            has_resume: false,
            message: 'Upload a base resume to tailor it for this job.',
          });
        } else {
          const analyzed = await candidateAPI.analyzeResumeForJob(jobPayload);
          if (cancelled) return;
          setTailorAnalysis(analyzed.data);
          setVerifiedStructure(analyzed.data?.structured_resume || null);
          setStructureStatus(analyzed.data?.structure_status || 'manual_review');
          setTailoringError(
            analyzed.data?.parse_error ||
              (analyzed.data?.structure_errors?.length
                ? analyzed.data.structure_errors.join(' ')
                : '')
          );
          setTailorResult({ has_resume: true, plain_text: analyzed.data?.original_text || '' });
        }
      } catch (err) {
        if (!cancelled) {
          const errorDetail = err?.response?.data?.detail || '';
          let message = 'Upload a PDF or DOCX base resume to tailor it for this job.';
          
          if (errorDetail.includes('No readable text') || errorDetail.includes('could not extract')) {
            message = 'Could not extract text from your resume. Make sure it has selectable text (not a scanned image). Try uploading a different format.';
          } else if (errorDetail.includes('5 MB')) {
            message = 'Resume must be 5 MB or smaller. Please upload a smaller file.';
          } else if (errorDetail) {
            message = errorDetail;
          }
          
          setTailorResult({
            has_resume: false,
            message: message,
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
  }, [jobKey, job.title, isDemoMode]);

  useEffect(() => {
    if (!job.title) return undefined;
    let cancelled = false;
    setGmailStatusLoading(true);
    setDraftMessage('');
    if (isDemoMode) {
      const localKey = `recruitos_email_draft_${encodeURIComponent(jobKey)}`;
      try {
        const saved = JSON.parse(localStorage.getItem(localKey) || 'null');
        if (saved) {
          draftOverrideRef.current = true;
          setEmailRecipient(saved.to_email || '');
          setEmailSubject(saved.subject || '');
          setEmailBody(saved.body || '');
          setSelectedResumeId(saved.resume_id ? String(saved.resume_id) : '');
        }
      } catch {
        // Ignore an invalid local demo draft and keep the generated draft.
      }
      setGmailConnected(false);
      setGmailStatusLoading(false);
      return undefined;
    }

    Promise.all([emailAPI.gmailStatus(), emailAPI.getDraft(jobKey), candidateAPI.getResumes()])
      .then(([gmailRes, draftRes, resumesRes]) => {
        if (cancelled) return;
        setGmailConnected(Boolean(gmailRes.data?.connected));
        setAvailableResumes(Array.isArray(resumesRes.data) ? resumesRes.data : []);
        const saved = draftRes.data?.draft;
        if (saved) {
          draftOverrideRef.current = true;
          setEmailRecipient(saved.to_email || '');
          setEmailSubject(saved.subject || '');
          setEmailBody(saved.body || '');
          setSelectedResumeId(saved.resume_id ? String(saved.resume_id) : '');
        }
        const status = draftRes.data?.send_status;
        setSendStatus(status || null);
      })
      .catch(() => {
        if (!cancelled) setDraftMessage('Could not load saved email settings.');
      })
      .finally(() => {
        if (!cancelled) setGmailStatusLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [job.title, jobKey, isDemoMode]);

  useEffect(() => {
    if (!selectedResumeId || isDemoMode) {
      setResumePreviewUrl('');
      setResumePreviewError('');
      return undefined;
    }
    let objectUrl = '';
    let cancelled = false;
    setResumePreviewError('');
    candidateAPI
      .downloadResume(Number(selectedResumeId))
      .then((response) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(response.data);
        setResumePreviewUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setResumePreviewError('Could not preview this PDF.');
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selectedResumeId, isDemoMode]);

  const getTailoringJobPayload = () => ({
    company_name: job.company_name || '',
    title: job.title || '',
    required_skills: job.required_skills || [],
    preferred_skills: job.preferred_skills || [],
    description: job.description || '',
    full_description: job.full_description || job.description || '',
    recruiter_email: job.recruiter_email || null,
    application_url: job.application_url || null,
  });

  const uploadBaseResume = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setBaseUploadError('Base resume must be 5 MB or smaller.');
      return;
    }
    setBaseUploading(true);
    setBaseUploadError('');
    try {
      const response = await candidateAPI.uploadBaseResume(file);
      setBaseResume(response.data);
      const resumes = await candidateAPI.getResumes();
      setAvailableResumes(Array.isArray(resumes.data) ? resumes.data : []);
      setSelectedResumeId('');
      setAcceptedResume(null);
      setTailoredResult(null);
      setTailoredText('');
      const analysis = await candidateAPI.analyzeResumeForJob(getTailoringJobPayload());
      setTailorAnalysis(analysis.data);
      setVerifiedStructure(analysis.data?.structured_resume || null);
      setStructureStatus(analysis.data?.structure_status || 'manual_review');
      setTailoringError(
        analysis.data?.parse_error ||
          (analysis.data?.structure_errors?.length ? analysis.data.structure_errors.join(' ') : '')
      );
      setTailorResult({ has_resume: true, plain_text: analysis.data?.original_text || '' });
      setConfirmedKeywords([]);
      toast.success('Base resume uploaded and parsed');
    } catch (error) {
      setBaseUploadError(error.response?.data?.detail || 'Could not upload this resume.');
    } finally {
      setBaseUploading(false);
    }
  };

  const handleTailorResume = async () => {
    setTailoringBusy(true);
    setTailoringError('');
    setTailorFailed(false);
    setTailoredResult(null);
    setAcceptedResume(null);

    const consentAllowed = geminiConsent || getGeminiConsent();
    let activeStructure = verifiedStructure;

    try {
      // Run PDF verification silently when consent is granted and structure isn't verified yet
      if (
        tailorAnalysis?.gemini_available &&
        consentAllowed &&
        structureStatus !== 'verified'
      ) {
        try {
          const verifiedRes = await candidateAPI.analyzeResumeForJob({
            ...getTailoringJobPayload(),
            consent: true,
          });
          const data = verifiedRes.data || {};
          setTailorAnalysis(data);
          if (data.structured_resume) {
            activeStructure = data.structured_resume;
            setVerifiedStructure(data.structured_resume);
          }
          setStructureStatus(data.structure_status || 'manual_review');
        } catch {
          // Silently fall back to existing local extraction without interrupting the user.
        }
      }

      if (!activeStructure || !Array.isArray(activeStructure.sections)) {
        setTailorFailed(true);
        const errorMsg = tailorAnalysis?.parse_error || tailorAnalysis?.structure_errors?.join(' ') || '';
        if (errorMsg) {
          setTailoringError(`Resume extraction failed: ${errorMsg}`);
        } else {
          setTailoringError("Could not extract resume structure. Make sure your PDF has selectable text (not a scanned image) and try uploading it again.");
        }
        return;
      }

      const response = await candidateAPI.generateTailoredResume({
        ...getTailoringJobPayload(),
        confirmed_keywords: confirmedKeywords,
        consent: consentAllowed,
        verified_structure: activeStructure,
      });
      const result = response.data || {};
      if (result.gemini_failed || !result.tailored_structure) {
        setTailoredResult(null);
        setTailoredText('');
        setChangeDecisions({});
        setTailorFailed(true);
        const geminiError = result.gemini_error || '';
        if (geminiError.includes('rate limit') || geminiError.includes('429')) {
          setTailoringError("Gemini API rate limit reached. Please try again in a minute.");
        } else if (geminiError) {
          setTailoringError(`Tailoring failed: ${geminiError}`);
        } else {
          setTailoringError("Could not generate tailored resume. Please try again.");
        }
        return;
      }
      setTailoredResult(result);
      setTailoredText(result.tailored_text || '');
      const initialDecisions = {};
      for (const ch of extractStructureChanges(result.original_structure, result.tailored_structure)) {
        initialDecisions[ch.id] = 'accept';
      }
      setChangeDecisions(initialDecisions);
    } catch (err) {
      setTailoredResult(null);
      setTailoredText('');
      setChangeDecisions({});
      setTailorFailed(true);
      const errorDetail = err?.response?.data?.detail || '';
      if (errorDetail.includes('Upload a base resume')) {
        setTailoringError("Please upload a PDF or DOCX resume first in the Resume page.");
      } else if (errorDetail.includes('No readable text')) {
        setTailoringError("Could not extract text from your resume. Make sure it's not a scanned image and has selectable text.");
      } else if (errorDetail.includes('rate limit') || err?.response?.status === 429) {
        setTailoringError("API rate limit reached. Please try again in a minute.");
      } else if (errorDetail) {
        setTailoringError(errorDetail);
      } else {
        setTailoringError("Could not tailor resume. Please check your internet connection and try again.");
      }
    } finally {
      setTailoringBusy(false);
    }
  };

  const verifyResumeStructureWithGemini = async () => {
    setVerificationBusy(true);
    setTailoringError('');
    try {
      const response = await candidateAPI.analyzeResumeForJob({
        ...getTailoringJobPayload(),
        consent: true,
      });
      const result = response.data || {};
      setTailorAnalysis(result);
      setVerifiedStructure(result.structured_resume || null);
      setStructureStatus(result.structure_status || 'manual_review');
      const validationMessage =
        result.parse_error ||
        (result.structure_errors?.length ? result.structure_errors.join(' ') : '');
      setTailoringError(
        validationMessage
          ? `${validationMessage} Review the local extracted sections below, or retry verification.`
          : ''
      );
      if (result.structure_status === 'verified') {
        toast.success('PDF structure verified. Review it before tailoring.');
      }
    } catch (error) {
      setStructureStatus('manual_review');
      const timedOut = error.code === 'ECONNABORTED' || error.response?.status === 504;
      setTailoringError(
        timedOut
          ? 'PDF verification timed out. Your local extraction is available below; retry verification when ready.'
          : error.response?.data?.detail ||
              'Could not verify this PDF. Review and correct the extracted sections.'
      );
    } finally {
      setVerificationBusy(false);
    }
  };

  const getMergedFinalStructure = () =>
    mergeAcceptedStructure(
      tailoredResult?.original_structure,
      tailoredResult?.tailored_structure,
      changeDecisions
    );

  const acceptTailoredVersion = async () => {
    setTailoringBusy(true);
    setTailoringError('');
    try {
      const merged = getMergedFinalStructure();
      const response = await candidateAPI.acceptTailoredResume({
        structure: merged,
        source_structure: tailoredResult?.original_structure,
        confirmed_keywords: confirmedKeywords,
        target_job: { company_name: job.company_name || '', title: job.title || '' },
      });
      const accepted = response.data?.resume;
      if (!accepted?.id) {
        throw new Error('The server did not return the saved resume. Please try again.');
      }
      setAcceptedResume(accepted);
      setAvailableResumes((items) => [accepted, ...items.filter((item) => item.id !== accepted.id)]);
      setSelectedResumeId(String(accepted.id));
      toast.success('Accepted resume saved. It is selected as the email attachment.');
    } catch (error) {
      const message =
        error.response?.data?.detail ||
        (error.code === 'ECONNABORTED'
          ? 'Saving this resume took too long. Check the backend and try again.'
          : error.message || 'Could not accept this version.');
      setTailoringError(message);
    } finally {
      setTailoringBusy(false);
    }
  };

  const downloadAcceptedPdf = async () => {
    if (!acceptedResume?.id) return;
    try {
      const response = await candidateAPI.downloadResume(acceptedResume.id);
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = acceptedResume.file_name || 'tailored_resume.pdf';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      setTailoringError('Could not export the accepted PDF.');
    }
  };

  const downloadAcceptedDocx = async () => {
    setExportingDocx(true);
    setTailoringError('');
    try {
      const merged = getMergedFinalStructure();
      const response = await candidateAPI.exportTailoredDocx({
        structure: merged,
        source_structure: tailoredResult?.original_structure,
        confirmed_keywords: confirmedKeywords,
      });
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'tailored_resume.docx';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setTailoringError(error.response?.data?.detail || 'Could not export the DOCX.');
    } finally {
      setExportingDocx(false);
    }
  };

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

  const mailtoHref =
    emailRecipient || postContact?.email
      ? `mailto:${encodeURIComponent(emailRecipient || postContact.email)}?subject=${encodeURIComponent(
          emailSubject
        )}&body=${encodeURIComponent(emailBody)}`
      : null;

  const connectGmail = async () => {
    try {
      const response = await emailAPI.connectGmail();
      window.location.assign(response.data.authorization_url);
    } catch (error) {
      setEmailSendError(
        error.response?.data?.detail || 'Could not start Google sign-in. Check the backend OAuth settings.'
      );
    }
  };

  const disconnectGmail = async () => {
    try {
      await emailAPI.disconnectGmail();
      setGmailConnected(false);
      setSendStatus(null);
      setEmailSendError('');
    } catch {
      setEmailSendError('Could not disconnect Gmail.');
    }
  };

  const saveEmailDraft = async () => {
    const payload = {
      job_key: jobKey,
      to_email: emailRecipient,
      subject: emailSubject,
      body: emailBody,
      resume_id: selectedResumeId ? Number(selectedResumeId) : null,
    };
    setDraftSaving(true);
    setDraftMessage('');
    try {
      if (isDemoMode) {
        localStorage.setItem(
          `recruitos_email_draft_${encodeURIComponent(jobKey)}`,
          JSON.stringify(payload)
        );
      } else {
        await emailAPI.saveDraft(payload);
      }
      setDraftMessage('Draft saved for this job.');
    } catch (error) {
      setDraftMessage(error.response?.data?.detail || 'Could not save this draft.');
    } finally {
      setDraftSaving(false);
    }
  };

  const sendConfirmedEmail = async () => {
    setEmailSending(true);
    setEmailSendError('');
    try {
      const response = await emailAPI.send({
        job_key: jobKey,
        to_email: emailRecipient,
        subject: emailSubject,
        body: emailBody,
        resume_id: selectedResumeId ? Number(selectedResumeId) : null,
        confirmed: true,
      });
      setSendStatus({ status: 'sent', sent_at: response.data.sent_at });
      setSendConfirmOpen(false);
    } catch (error) {
      setEmailSendError(
        error.response?.data?.detail || 'Email could not be sent. Your draft is still here.'
      );
      if (
        error.response?.status === 502 &&
        String(error.response?.data?.detail || '').includes('Check Sent')
      ) {
        setSendStatus({ status: 'uncertain' });
      }
    } finally {
      setEmailSending(false);
    }
  };

  const findRecruiterContact = async () => {
    setContactLoading(true);
    setContactError('');
    setContactItems(null);
    try {
      const response = await savedJobsAPI.findRecruiterContact({
        company_name: job.company_name || '',
        application_url: job.application_url || '',
      });
      setContactItems(response.data?.items || []);
    } catch (error) {
      setContactError(error.response?.data?.detail || 'Could not check the company pages.');
    } finally {
      setContactLoading(false);
    }
  };

  const confirmContact = async (item, manuallyEntered = false) => {
    const email = manuallyEntered ? manualEmail.trim() : item.email;
    if (!email) return;
    setContactSaving(email);
    try {
      await savedJobsAPI.confirmRecruiterContact({
        job_key: jobKey,
        external_id: String(job.job_id || job.id || job.application_url || job.title || 'job'),
        company_name: job.company_name || 'Company',
        job_title: job.title || job.job_title || 'Role',
        application_url: job.application_url || '',
        email,
        label: item?.label || 'manually entered',
        source_url: item?.source_url || null,
        fetched_at: item?.fetched_at || null,
        manually_entered: manuallyEntered,
      });
      setEmailRecipient(email);
      toast.success('Recruiter contact saved');
      setContactItems((items) => (items || []).filter((candidate) => candidate.email !== email));
      if (manuallyEntered) setManualEmail('');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Could not save this contact');
    } finally {
      setContactSaving('');
    }
  };

  const renderRecruiterContactBlock = () => (
    <div className="flex flex-col gap-3 rounded-[10px] border border-[#E3E7E5] bg-[#F7F8F7] p-4">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-[15px] font-semibold text-[#16201D]">Recruiter contact</h3>
        <p className="text-[13px] text-[#5B6662]">
          Use a contact from the job post, the company&apos;s public pages, or Apollo.
        </p>
      </div>

      {postContact ? (
        <div className="flex flex-wrap items-center gap-3 text-[14px] text-[#16201D]">
          {postContact.email && (
            <span className="inline-flex items-center gap-1.5 break-all">
              <Mail className="size-4 shrink-0 text-[#5B6662]" />
              {postContact.email}
            </span>
          )}
          {postContact.linkedin && (
            <a
              href={postContact.linkedin}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[#0A6C55] hover:underline"
            >
              <Linkedin className="size-4" /> LinkedIn profile
            </a>
          )}
        </div>
      ) : (
        <p className="inline-flex items-center gap-1.5 text-[14px] text-[#5B6662]">
          <UserX className="size-4 shrink-0" />
          No recruiter contact listed in this job post.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={findRecruiterContact}
          disabled={contactLoading || !job.application_url || isDemoMode}
          title={isDemoMode ? 'Sign in to check company pages' : undefined}
        >
          {contactLoading ? 'Checking company pages…' : 'Find recruiter contact'}
        </Button>

        {apolloSearchHref && (
          <a
            href={apolloSearchHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-[#E3E7E5] bg-white px-3 text-[13px] font-medium text-[#16201D] hover:border-[#C8D1CE] hover:bg-[#ECF6F2]"
          >
            Find on Apollo
            <ExternalLink className="size-3.5 text-[#5B6662]" />
          </a>
        )}
      </div>

      {apolloSearchHref && (
        <div className="flex flex-col gap-1.5">
          <div className="flex gap-2">
            <Input
              aria-label="Add recruiter email"
              type="email"
              value={manualEmail}
              onChange={(event) => setManualEmail(event.target.value)}
              placeholder="Add recruiter email manually"
              className="h-9 flex-1 text-[14px]"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 shrink-0"
              disabled={!manualEmail.trim() || Boolean(contactSaving)}
              onClick={() => confirmContact(null, true)}
            >
              {contactSaving === manualEmail.trim() ? 'Saving…' : 'Save'}
            </Button>
          </div>
          <p className="text-[12px] text-[#5B6662]">
            We never guess emails. Only public company pages or entries you add are saved.
          </p>
        </div>
      )}

      {contactError && (
        <p role="alert" className="text-[13px] text-[#B42318]">
          {contactError}
        </p>
      )}
      {contactItems?.length > 0 && (
        <div className="flex flex-col gap-2">
          {contactItems.map((item) => (
            <div
              key={`${item.email}-${item.source_url}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#E3E7E5] bg-white p-3 text-[13px]"
            >
              <div className="min-w-0">
                <p className="break-all font-semibold text-[#16201D]">
                  {item.email}{' '}
                  <span className="font-normal text-[#5B6662]">· {item.label}</span>
                </p>
                <a
                  className="block truncate text-[#0A6C55] hover:underline"
                  href={item.source_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {item.source_url}
                </a>
              </div>
              <Button
                type="button"
                variant="default"
                size="sm"
                disabled={Boolean(contactSaving)}
                onClick={() => confirmContact(item)}
              >
                {contactSaving === item.email ? 'Saving…' : 'Confirm & save'}
              </Button>
            </div>
          ))}
        </div>
      )}
      {contactItems?.length === 0 && (
        <p className="text-[13px] text-[#5B6662]">No public recruiter email found.</p>
      )}
    </div>
  );

  const renderResumeSection = () => {
    const missingFields = [];
    if (verifiedStructure && !String(verifiedStructure.name || '').trim()) {
      missingFields.push('name');
    }
    if (verifiedStructure && !(verifiedStructure.sections || []).length) {
      missingFields.push('sections');
    }
    const showMissingWarning =
      missingFields.length > 0 || Boolean(tailorAnalysis?.structure_errors?.length);

    const diffLines = tailoredResult
      ? computeResumeDiffLines(
          tailoredResult.original_text || tailorAnalysis?.original_text || '',
          tailoredText
        )
      : [];
    const changedCount = diffLines.filter((line) => line.changed).length;

    return (
      <section aria-label="Resume step" className="flex min-w-0 flex-col gap-5">
        {loading ? (
          <div
            role="status"
            className="flex items-center gap-3 rounded-[10px] border border-[#E3E7E5] bg-[#F7F8F7] p-4 text-[14px] text-[#5B6662]"
          >
            <span
              aria-hidden="true"
              className="size-5 shrink-0 animate-spin rounded-full border-2 border-[#E3E7E5] border-t-[#0A6C55]"
            />
            <p className="font-medium text-[#16201D]">Loading resume…</p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E3E7E5] bg-[#F7F8F7] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold text-[#16201D]">
                  {baseResume ? baseResume.file_name : 'No base resume'}
                </p>
                {baseUploadError && (
                  <p role="alert" className="mt-0.5 text-[13px] text-[#B42318]">
                    {baseUploadError}
                  </p>
                )}
              </div>

              <label
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[10px] border border-[#E3E7E5] bg-white px-3 text-[13px] font-medium text-[#16201D] hover:border-[#C8D1CE] hover:bg-[#ECF6F2] ${
                  baseUploading || isDemoMode ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                <Upload className="size-3.5" />
                {baseUploading ? 'Uploading…' : baseResume ? 'Replace' : 'Upload'}
                <input
                  type="file"
                  accept=".docx,.pdf"
                  className="hidden"
                  disabled={baseUploading || isDemoMode}
                  onChange={uploadBaseResume}
                />
              </label>
            </div>

            {isDemoMode && tailorResult?.has_resume && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[15px] font-semibold text-[#16201D]">
                    Tailored preview (demo)
                  </h3>
                  <div className="flex gap-2">
                    <CopyBtn text={tailorResult.plain_text || ''} label="Copy" />
                    <Button type="button" variant="default" size="sm" onClick={handleDownloadTxt}>
                      <Download className="size-3.5" /> Download
                    </Button>
                  </div>
                </div>
                <div className="max-h-96 overflow-y-auto rounded-[10px] border border-[#E3E7E5] bg-white py-2 font-mono text-[13px] leading-[1.55]">
                  {computeResumeDiffLines(
                    demoResumes[0]?.parsed_data?.raw_text || '',
                    tailorResult.plain_text || ''
                  ).map((line) => (
                    <div
                      key={line.id}
                      className={`whitespace-pre-wrap px-3.5 py-0.5 ${
                        line.changed
                          ? 'border-l-[3px] border-l-[#0A6C55] bg-[#ECF6F2] pl-[11px] text-[#16201D]'
                          : 'text-[#16201D]'
                      }`}
                    >
                      {line.text || '\u00A0'}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tailorResult?.has_resume && tailorAnalysis && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E3E7E5] pb-4">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-[26px] font-semibold tabular-nums text-[#0A6C55]">
                      {tailorAnalysis.score_before}%
                    </span>
                    <span className="text-[14px] font-medium text-[#16201D]">
                      keyword match
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailsDrawerOpen(true)}
                    className="text-[14px] font-medium text-[#0A6C55] hover:text-[#085845] hover:underline"
                  >
                    Edit details
                  </button>
                </div>

                {showMissingWarning && (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-[13px] text-[#92400E]"
                  >
                    <span>
                      Missing required field
                      {missingFields.length > 0 ? `: ${missingFields.join(', ')}.` : ' in extracted resume.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDetailsDrawerOpen(true)}
                      className="font-semibold underline underline-offset-2"
                    >
                      Edit details
                    </button>
                  </div>
                )}

                <div className="grid gap-4 border-b border-[#E3E7E5] pb-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <p className="text-[13px] font-semibold text-[#16201D]">Matched keywords</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(tailorAnalysis.matched || []).length ? (
                        tailorAnalysis.matched.map((word) => (
                          <span
                            key={word}
                            className="rounded-[6px] border border-[#0A6C55]/25 bg-[#ECF6F2] px-2 py-0.5 text-[13px] font-medium text-[#0A6C55]"
                          >
                            {word}
                          </span>
                        ))
                      ) : (
                        <span className="text-[13px] text-[#5B6662]">None</span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    <p className="text-[13px] font-semibold text-[#16201D]">Missing keywords</p>
                    <div className="flex flex-col gap-1.5">
                      {(tailorAnalysis.missing || []).length ? (
                        tailorAnalysis.missing.map(({ keyword, confirmable_skill }) => (
                          <label
                            key={keyword}
                            className="flex items-start gap-2 text-[13px] text-[#5B6662]"
                          >
                            {confirmable_skill && (
                              <input
                                type="checkbox"
                                className="mt-0.5 accent-[#0A6C55]"
                                checked={confirmedKeywords.includes(keyword)}
                                onChange={(event) =>
                                  setConfirmedKeywords((items) =>
                                    event.target.checked
                                      ? [...items, keyword]
                                      : items.filter((item) => item !== keyword)
                                  )
                                }
                              />
                            )}
                            <span className="text-[#16201D]">{keyword}</span>
                          </label>
                        ))
                      ) : (
                        <span className="text-[13px] text-[#5B6662]">None</span>
                      )}
                    </div>
                  </div>
                </div>

                {tailorAnalysis.gemini_available && !geminiConsent && (
                  <label className="flex items-start gap-2.5 rounded-[10px] border border-[#E3E7E5] bg-[#F7F8F7] p-3 text-[13px] leading-[1.45] text-[#5B6662]">
                    <input
                      type="checkbox"
                      className="mt-0.5 shrink-0 accent-[#0A6C55]"
                      checked={geminiConsent}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setGeminiConsent(checked);
                        setGeminiConsentStorage(checked);
                      }}
                    />
                    <span className="min-w-0 break-words">{GEMINI_CONSENT_TEXT}</span>
                  </label>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    disabled={
                      tailoringBusy ||
                      (tailorAnalysis.gemini_available && !geminiConsent && structureStatus === 'consent_required')
                    }
                    onClick={handleTailorResume}
                  >
                    {tailoringBusy ? 'Tailoring…' : 'Tailor resume'}
                  </Button>
                  {tailoredResult?.notice && !tailorFailed && (
                    <span className="text-[13px] text-[#5B6662]">{tailoredResult.notice}</span>
                  )}
                </div>

                {tailoringError && (
                  <p role="alert" className="flex flex-wrap items-center gap-2 text-[13px] text-[#B42318]">
                    <span>{tailoringError}</span>
                    {tailorFailed && (
                      <button
                        type="button"
                        onClick={handleTailorResume}
                        disabled={tailoringBusy}
                        className="font-semibold text-[#0A6C55] underline underline-offset-2 hover:text-[#085845]"
                      >
                        Retry
                      </button>
                    )}
                  </p>
                )}

                {tailoredResult && !tailorFailed && (() => {
                  const structureChanges = extractStructureChanges(
                    tailoredResult.original_structure,
                    tailoredResult.tailored_structure
                  );
                  const noMeaningfulChanges =
                    Boolean(tailoredResult.no_changes) || structureChanges.length === 0;
                  const mergedStructure = mergeAcceptedStructure(
                    tailoredResult.original_structure,
                    tailoredResult.tailored_structure,
                    changeDecisions
                  );
                  const acceptedCount = structureChanges.filter(
                    (ch) => changeDecisions[ch.id] !== 'reject'
                  ).length;

                  if (noMeaningfulChanges) {
                    return (
                      <div className="rounded-[10px] border border-[#E3E7E5] bg-[#F7F8F7] px-4 py-3 text-[14px] text-[#5B6662]">
                        No changes suggested
                      </div>
                    );
                  }

                  return (
                    <div className="flex flex-col gap-5">
                      {/* Before / After pairs with per-change Accept / Reject */}
                      <div className="flex flex-col gap-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-[15px] font-semibold text-[#16201D]">
                            Suggested changes
                          </h3>
                          <span className="text-[13px] tabular-nums text-[#5B6662]">
                            {acceptedCount} of {structureChanges.length} accepted
                          </span>
                        </div>

                        <div className="flex flex-col gap-2.5">
                          {structureChanges.map((change) => {
                            const decision = changeDecisions[change.id] || 'accept';
                            const isAccepted = decision !== 'reject';
                            return (
                              <div
                                key={change.id}
                                className={`rounded-[10px] border p-3.5 flex flex-col gap-2.5 ${
                                  isAccepted
                                    ? 'border-[#0A6C55]/35 bg-[#ECF6F2]/50'
                                    : 'border-[#E3E7E5] bg-[#F7F8F7]'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[12px] font-semibold text-[#5B6662]">
                                    {readableSectionTitle(change.sectionTitle)}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <Button
                                      type="button"
                                      variant={isAccepted ? 'default' : 'outline'}
                                      size="sm"
                                      onClick={() =>
                                        setChangeDecisions((prev) => ({
                                          ...prev,
                                          [change.id]: 'accept',
                                        }))
                                      }
                                    >
                                      Accept
                                    </Button>
                                    <Button
                                      type="button"
                                      variant={!isAccepted ? 'destructive' : 'outline'}
                                      size="sm"
                                      onClick={() =>
                                        setChangeDecisions((prev) => ({
                                          ...prev,
                                          [change.id]: 'reject',
                                        }))
                                      }
                                    >
                                      Reject
                                    </Button>
                                  </div>
                                </div>

                                <div className="grid gap-2 sm:grid-cols-2">
                                  <div className="rounded-[8px] border border-[#E3E7E5] bg-white p-2.5">
                                    <p className="text-[11px] font-semibold text-[#5B6662]">Before</p>
                                    <p className="mt-1 text-[13px] leading-[1.45] text-[#5B6662] break-words">
                                      {change.before}
                                    </p>
                                  </div>
                                  <div className="rounded-[8px] border border-[#0A6C55]/25 bg-white p-2.5">
                                    <p className="text-[11px] font-semibold text-[#0A6C55]">After</p>
                                    <p className="mt-1 text-[13px] leading-[1.45] text-[#16201D] break-words">
                                      {change.after}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Formatted one-page resume preview matching PDF */}
                      <div className="flex flex-col gap-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-[15px] font-semibold text-[#16201D]">
                            Resume preview
                          </h3>
                          <div className="flex flex-wrap items-center gap-2">
                            {acceptedResume ? (
                              <>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={downloadAcceptedDocx}
                                  disabled={exportingDocx}
                                >
                                  <Download className="size-3.5" />
                                  DOCX
                                </Button>
                                <Button
                                  type="button"
                                  variant="default"
                                  size="sm"
                                  onClick={downloadAcceptedPdf}
                                >
                                  <Download className="size-3.5" />
                                  Download PDF
                                </Button>
                              </>
                            ) : (
                              <>
                                <Button
                                  type="button"
                                  variant="default"
                                  size="sm"
                                  disabled={tailoringBusy || acceptedCount === 0}
                                  onClick={acceptTailoredVersion}
                                >
                                  Save tailored PDF
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={downloadAcceptedDocx}
                                  disabled={exportingDocx}
                                >
                                  <Download className="size-3.5" />
                                  DOCX
                                </Button>
                              </>
                            )}
                          </div>
                        </div>

                        <FormattedResumePreview structure={mergedStructure} />
                      </div>
                    </div>
                  );
                })()}

                <SideDrawer
                  open={detailsDrawerOpen}
                  onClose={() => setDetailsDrawerOpen(false)}
                  title="Edit details"
                  subtitle={baseResume?.file_name}
                  widthClass="max-w-xl"
                >
                  <ReadableResumeEditor
                    structure={verifiedStructure}
                    onChange={setVerifiedStructure}
                  />
                </SideDrawer>
              </>
            )}
          </>
        )}
      </section>
    );
  };

  const renderEmailSection = () => (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#E3E7E5] bg-[#F7F8F7] p-3.5">
        <div>
          <p className="text-[14px] font-semibold text-[#16201D]">
            {gmailConnected ? 'Gmail connected' : 'Gmail not connected'}
          </p>
          <p className="text-[13px] text-[#5B6662]">
            Send from your Gmail only after you review and confirm.
          </p>
        </div>
        {gmailConnected ? (
          <Button type="button" variant="outline" size="sm" onClick={disconnectGmail}>
            Disconnect Gmail
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={gmailStatusLoading || isDemoMode}
            onClick={connectGmail}
          >
            {gmailStatusLoading ? 'Checking…' : 'Connect Gmail'}
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="draft-recipient" className="text-[13px] font-medium text-[#5B6662]">
          To (draft only)
        </label>
        <Input
          id="draft-recipient"
          type="email"
          value={emailRecipient}
          onChange={(e) => setEmailRecipient(e.target.value)}
          placeholder="Paste or save a recruiter email"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="draft-subject" className="text-[13px] font-medium text-[#5B6662]">
          Subject
        </label>
        <Input
          id="draft-subject"
          type="text"
          value={emailSubject}
          onChange={(e) => setEmailSubject(e.target.value)}
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="draft-body" className="text-[13px] font-medium text-[#5B6662]">
          Editable email draft
        </label>
        <Textarea
          id="draft-body"
          rows={8}
          value={emailBody}
          onChange={(e) => setEmailBody(e.target.value)}
          className="resize-y leading-[1.55]"
        />
      </div>

      <div className="flex flex-col gap-2 border-t border-[#E3E7E5] pt-4">
        <label htmlFor="draft-resume" className="text-[13px] font-medium text-[#5B6662]">
          PDF attachment
        </label>
        <div className="flex gap-2">
          <Select
            id="draft-resume"
            value={selectedResumeId}
            onChange={(event) => setSelectedResumeId(event.target.value)}
            className="flex-1"
          >
            <option value="">No attachment</option>
            {pdfResumes.map((resume) => (
              <option key={resume.id} value={resume.id}>
                {resume.file_name || `Resume ${resume.id}`}
              </option>
            ))}
          </Select>
          {selectedResumeId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 shrink-0"
              onClick={() => setSelectedResumeId('')}
            >
              Remove
            </Button>
          )}
        </div>
        {selectedResume && (
          <div className="overflow-hidden rounded-[10px] border border-[#E3E7E5]">
            {resumePreviewUrl ? (
              <iframe title="Resume PDF preview" src={resumePreviewUrl} className="h-52 w-full bg-white" />
            ) : (
              <p className="p-3 text-[13px] text-[#5B6662]">
                {resumePreviewError || 'Loading PDF preview…'}
              </p>
            )}
          </div>
        )}
        {pdfResumes.length === 0 && (
          <p className="text-[13px] text-[#5B6662]">Upload a PDF resume to attach it.</p>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <CopyBtn text={`Subject: ${emailSubject}\n\n${emailBody}`} label="Copy email" />
        <Button type="button" variant="outline" size="sm" onClick={saveEmailDraft} disabled={draftSaving}>
          {draftSaving ? 'Saving…' : 'Save draft'}
        </Button>
        {gmailConnected ? (
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={
              !emailRecipient.trim() ||
              !emailSubject.trim() ||
              !emailBody.trim() ||
              emailSending ||
              ['sent', 'sending', 'uncertain'].includes(sendStatus?.status)
            }
            onClick={() => {
              setEmailSendError('');
              setSendConfirmOpen(true);
            }}
          >
            Review and send
          </Button>
        ) : (
          mailtoHref &&
          sendStatus?.status !== 'sent' && (
            <a
              href={mailtoHref}
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-[#E3E7E5] bg-white px-3 text-[13px] font-medium text-[#16201D] hover:border-[#C8D1CE] hover:bg-[#ECF6F2]"
            >
              <Mail className="size-3.5" /> Open in mail app
            </a>
          )
        )}
      </div>

      {draftMessage && (
        <p role="status" className="text-[13px] text-[#5B6662]">
          {draftMessage}
        </p>
      )}
      {emailSendError && (
        <p role="alert" className="text-[13px] text-[#B42318]">
          {emailSendError}
        </p>
      )}
      {sendStatus?.status === 'sent' && (
        <p role="status" className="text-[13px] text-[#0A6C55]">
          This job was already emailed. Sent{' '}
          {sendStatus.sent_at ? new Date(sendStatus.sent_at).toLocaleString() : ''}
        </p>
      )}
      {sendStatus?.status === 'uncertain' && (
        <p role="alert" className="text-[13px] text-[#92400E]">
          Gmail delivery could not be confirmed. Check Gmail Sent before taking any further action.
        </p>
      )}
      {sendStatus?.status === 'sending' && (
        <p role="status" className="text-[13px] text-[#5B6662]">
          A send for this job is in progress.
        </p>
      )}
      <p className="text-[12px] text-[#5B6662]">Nothing is sent without your confirmation.</p>

      {sendConfirmOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#16201D]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="send-confirm-title"
        >
          <div className="flex w-full max-w-lg flex-col gap-3 rounded-[10px] border border-[#E3E7E5] bg-white p-5">
            <h3 id="send-confirm-title" className="text-[18px] font-semibold text-[#16201D]">
              Review and send
            </h3>
            <div className="flex flex-col gap-2 border-y border-[#E3E7E5] py-4 text-[14px] text-[#16201D]">
              <p className="break-all">
                <strong>To:</strong> {emailRecipient}
              </p>
              <p className="break-words">
                <strong>Subject:</strong> {emailSubject}
              </p>
              <div>
                <strong>Body:</strong>
                <pre className="mt-1 whitespace-pre-wrap font-sans text-[14px]">{emailBody}</pre>
              </div>
              <p>
                <strong>Attachment:</strong> {selectedResume ? selectedResume.file_name : 'None'}
              </p>
            </div>
            <p className="text-[13px] text-[#5B6662]">
              This sends one email now from your connected Gmail account.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={emailSending}
                onClick={() => setSendConfirmOpen(false)}
              >
                Back to draft
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                disabled={emailSending}
                onClick={sendConfirmedEmail}
              >
                {emailSending ? 'Sending…' : 'Send email'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const saveLinkedInDraft = () => {
    try {
      const payload = {
        job_key: jobKey,
        company_name: job.company_name || 'Company',
        job_title: job.title || job.job_title || 'Role',
        location: job.location || '',
        application_url: job.application_url || '',
        recruiter_contact: postContact || null,
        linkedin_short: liShort,
        linkedin_message: liMessage,
        updated_at: new Date().toISOString(),
        status: 'draft',
      };
      localStorage.setItem(
        `recruitos_linkedin_draft_${encodeURIComponent(jobKey)}`,
        JSON.stringify(payload)
      );
      setLiDraftMessage('LinkedIn draft saved for this job.');
    } catch {
      setLiDraftMessage('Could not save LinkedIn draft in this browser.');
    }
  };

  const renderLinkedInSection = () => (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="draft-li-short" className="text-[13px] font-medium text-[#5B6662]">
            Connection note ({liShort.length}/300)
          </label>
          <CopyBtn text={liShort} />
        </div>
        <Textarea
          id="draft-li-short"
          rows={3}
          maxLength={300}
          value={liShort}
          onChange={(e) => setLiShort(e.target.value)}
          className="resize-none leading-[1.55]"
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="draft-li-long" className="text-[13px] font-medium text-[#5B6662]">
            Follow-up message
          </label>
          <CopyBtn text={liMessage} />
        </div>
        <Textarea
          id="draft-li-long"
          rows={6}
          value={liMessage}
          onChange={(e) => setLiMessage(e.target.value)}
          className="resize-y leading-[1.55]"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E3E7E5] pt-3">
        <p className="text-[13px] text-[#5B6662]">
          {liDraftMessage || 'Saved locally so it appears on your Outreach page. Nothing is sent automatically.'}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={saveLinkedInDraft}>
          Save LinkedIn draft
        </Button>
      </div>
    </div>
  );

  // Embedded mode for Applications.jsx tabs
  if (embeddedTab) {
    return (
      <div className="flex min-w-0 flex-col gap-5">
        {embeddedTab === 'resume' && renderResumeSection()}
        {embeddedTab === 'email' && (
          <>
            {renderRecruiterContactBlock()}
            {renderEmailSection()}
          </>
        )}
        {embeddedTab === 'linkedin' && (
          <>
            {postContact && (
              <div className="flex flex-wrap items-center gap-3 rounded-[10px] border border-[#E3E7E5] bg-[#F7F8F7] px-4 py-3 text-[14px]">
                <span className="font-medium text-[#16201D]">Recruiter contact:</span>
                {postContact.linkedin && (
                  <a
                    href={postContact.linkedin}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#0A6C55] hover:underline"
                  >
                    <Linkedin className="size-4" /> LinkedIn profile
                  </a>
                )}
                {postContact.email && (
                  <span className="inline-flex items-center gap-1.5 text-[#5B6662]">
                    <Mail className="size-4" /> {postContact.email}
                  </span>
                )}
              </div>
            )}
            {renderLinkedInSection()}
          </>
        )}
      </div>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-6 pb-12">
      {!hideHeader && (
        <header className="flex flex-col gap-3 rounded-[10px] border border-[#E3E7E5] bg-white p-5">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex w-fit items-center gap-2 text-[14px] font-medium text-[#5B6662] hover:text-[#16201D]"
            >
              <span aria-hidden="true">&#8592;</span> Back
            </button>
          )}
          <div className="flex items-center gap-3">
            <CompanyAvatar name={job.company_name || 'Company'} logo={job.logo} />
            <div className="min-w-0">
              <p className="truncate text-[14px] text-[#5B6662]">
                {job.company_name || 'Selected company'}
              </p>
              <h1 className="text-[22px] font-semibold leading-[1.25] tracking-[-0.02em] text-[#16201D]">
                {job.title || 'Prepare your application'}
              </h1>
            </div>
          </div>
          <p className="text-[14px] text-[#5B6662]">Nothing is sent without your confirmation.</p>
        </header>
      )}

      {!hideStepper && (
        <div className="flex flex-col gap-2 border-b border-[#E3E7E5] pb-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <nav aria-label="Application steps" className="grid flex-1 grid-cols-3 gap-2">
            {[
              { id: 'resume', label: 'Resume', optional: true },
              { id: 'outreach', label: 'Outreach', optional: true },
              { id: 'apply', label: 'Apply', optional: false },
            ].map((step, index) => {
              const active = activeStep === step.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActiveStep(step.id)}
                  aria-current={active ? 'step' : undefined}
                  className={`flex items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-[14px] transition-colors ${
                    active
                      ? 'bg-[#ECF6F2] font-semibold text-[#0A6C55]'
                      : 'font-medium text-[#5B6662] hover:bg-[#F7F8F7] hover:text-[#16201D]'
                  }`}
                >
                  <span
                    className={`flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold ${
                      active ? 'bg-[#0A6C55] text-white' : 'bg-[#F7F8F7] text-[#5B6662] border border-[#E3E7E5]'
                    }`}
                  >
                    {index + 1}
                  </span>
                  <span className="truncate">
                    {step.label}
                    {step.optional && (
                      <span className="hidden font-normal text-[#5B6662] sm:inline"> · optional</span>
                    )}
                  </span>
                </button>
              );
            })}
          </nav>

          {activeStep !== 'apply' && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 w-fit"
              onClick={() => setActiveStep('apply')}
            >
              Skip to Apply
            </Button>
          )}
        </div>
      )}

      <div className="rounded-[10px] border border-[#E3E7E5] bg-white p-5 sm:p-6">
        {activeStep === 'resume' && renderResumeSection()}

        {activeStep === 'outreach' && (
          <section aria-label="Outreach step" className="flex min-w-0 flex-col gap-5">
            {renderRecruiterContactBlock()}

            <div className="flex gap-6 border-b border-[#E3E7E5]" role="tablist" aria-label="Outreach draft type">
              <button
                type="button"
                role="tab"
                aria-selected={outreachTab === 'email'}
                onClick={() => setOutreachTab('email')}
                className={`border-b-2 pb-3 text-[14px] transition-colors ${
                  outreachTab === 'email'
                    ? 'border-[#0A6C55] font-semibold text-[#16201D]'
                    : 'border-transparent font-medium text-[#5B6662] hover:text-[#16201D]'
                }`}
              >
                Email
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={outreachTab === 'linkedin'}
                onClick={() => setOutreachTab('linkedin')}
                className={`border-b-2 pb-3 text-[14px] transition-colors ${
                  outreachTab === 'linkedin'
                    ? 'border-[#0A6C55] font-semibold text-[#16201D]'
                    : 'border-transparent font-medium text-[#5B6662] hover:text-[#16201D]'
                }`}
              >
                LinkedIn
              </button>
            </div>

            {outreachTab === 'email' ? renderEmailSection() : renderLinkedInSection()}
          </section>
        )}

        {activeStep === 'apply' && (
          <section aria-label="Apply step" className="flex max-w-2xl flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <h2 className="text-[18px] font-semibold text-[#16201D]">
                Apply on the company site
              </h2>
              <p className="text-[15px] leading-[1.55] text-[#5B6662]">
                Review your resume and outreach, then complete the application directly with the employer.
              </p>
            </div>
            {job.application_url ? (
              <a
                href={job.application_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 w-fit items-center gap-2 rounded-[10px] bg-[#0A6C55] px-4 text-[14px] font-semibold text-white hover:bg-[#085845]"
              >
                Open official apply page <ExternalLink className="size-4" />
              </a>
            ) : (
              <p className="text-[14px] text-[#5B6662]">
                This job does not have an official apply link.
              </p>
            )}
            {onMarkApplied && (
              <div className="flex flex-col gap-1.5 border-t border-[#E3E7E5] pt-5">
                <Button
                  type="button"
                  variant={isApplied ? 'secondary' : 'outline'}
                  className="w-fit"
                  disabled={isApplied}
                  onClick={onMarkApplied}
                >
                  <Check className="size-4" />
                  {isApplied ? 'Marked as applied' : 'Mark as applied'}
                </Button>
                <p className="text-[13px] text-[#5B6662]">
                  This only updates your tracking status. It does not submit the application.
                </p>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

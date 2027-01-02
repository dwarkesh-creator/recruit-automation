import { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import {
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
import { candidateAPI, emailAPI, savedJobsAPI } from '../services/api';
import { useApp } from '../context/AppContext';
import CompanyAvatar from './shared/CompanyAvatar';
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
      {copied ? <Check className="h-3.5 w-3.5 theme-text-secondary" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? 'Copied' : label}
    </button>
  );
}

function readableSectionTitle(title) {
  const value = String(title || '').toLocaleLowerCase();
  return value ? value[0].toLocaleUpperCase() + value.slice(1) : 'Section';
}

function ReadableResumeEditor({ structure, onChange }) {
  if (!structure) return <p className="text-sm theme-text-secondary">The local extraction is unavailable. Replace the resume and try again.</p>;

  const update = (change) => onChange((current) => ({ ...current, ...change }));
  const updateContact = (index, value) => onChange((current) => ({
    ...current,
    contact_details: (current.contact_details || []).map((contact, contactIndex) => contactIndex === index ? value : contact),
  }));
  const updateLine = (sectionIndex, itemIndex, patch) => onChange((current) => {
    const sections = [...(current.sections || [])];
    const section = { ...sections[sectionIndex], items: [...sections[sectionIndex].items] };
    section.items[itemIndex] = { ...section.items[itemIndex], ...patch };
    sections[sectionIndex] = section;
    return { ...current, sections };
  });
  const addLine = (sectionIndex) => onChange((current) => {
    const sections = [...(current.sections || [])];
    sections[sectionIndex] = {
      ...sections[sectionIndex],
      items: [...(sections[sectionIndex].items || []), { kind: 'text', text: '', left: '', right: '', spans: [] }],
    };
    return { ...current, sections };
  });

  return (
    <div className="space-y-7">
      <section className="space-y-3 border-b border-line pb-5">
        <div>
          <label htmlFor="resume-verified-name" className="label-clean">Name</label>
          <input id="resume-verified-name" className="input-clean text-base font-semibold" value={structure.name || ''} onChange={(event) => update({ name: event.target.value })} />
        </div>
        {(structure.contact_details || []).map((contact, index) => (
          <div key={`contact-${index}`}>
            <label htmlFor={`resume-contact-${index}`} className="label-clean">Contact details</label>
            <input id={`resume-contact-${index}`} className="input-clean" value={contact} onChange={(event) => updateContact(index, event.target.value)} />
          </div>
        ))}
        {structure.headline !== undefined && (
          <div>
            <label htmlFor="resume-verified-headline" className="label-clean">Headline</label>
            <input id="resume-verified-headline" className="input-clean" value={structure.headline || ''} onChange={(event) => update({ headline: event.target.value })} />
          </div>
        )}
      </section>

      {(structure.sections || []).map((section, sectionIndex) => (
        <section key={`${section.title}-${sectionIndex}`} className="space-y-3 border-b border-line pb-5 last:border-0">
          <h3 className="font-display text-lg font-semibold theme-text-primary">{readableSectionTitle(section.title)}</h3>
          {(section.items || []).map((item, itemIndex) => (
            <div key={`${section.title}-${itemIndex}`} className="grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start">
              {item.kind === 'bullet' && <span aria-hidden="true" className="pt-2 theme-text-secondary">•</span>}
              {item.kind === 'row' ? (
                <div className="grid min-w-0 gap-2 sm:col-span-1 sm:grid-cols-2">
                  <input
                    aria-label={`${readableSectionTitle(section.title)} line ${itemIndex + 1} left`}
                    className="input-clean"
                    value={item.left || ''}
                    onChange={(event) => {
                      const left = event.target.value;
                      const separator = section.title === 'TECHNICAL SKILLS' ? ': ' : ' | ';
                      updateLine(sectionIndex, itemIndex, { left, text: `${left}${separator}${item.right || ''}`, spans: [] });
                    }}
                  />
                  <input
                    aria-label={`${readableSectionTitle(section.title)} line ${itemIndex + 1} right`}
                    className="input-clean"
                    value={item.right || ''}
                    onChange={(event) => {
                      const right = event.target.value;
                      const separator = section.title === 'TECHNICAL SKILLS' ? ': ' : ' | ';
                      updateLine(sectionIndex, itemIndex, { right, text: `${item.left || ''}${separator}${right}`, spans: [] });
                    }}
                  />
                </div>
              ) : (
                <textarea
                  aria-label={`${readableSectionTitle(section.title)} line ${itemIndex + 1}`}
                  rows={item.kind === 'bullet' ? 2 : 1}
                  className="input-clean min-w-0 resize-y leading-relaxed"
                  value={item.text || ''}
                  onChange={(event) => updateLine(sectionIndex, itemIndex, { text: event.target.value, spans: [] })}
                />
              )}
            </div>
          ))}
          {!(section.items || []).length && (
            <div className="flex flex-wrap items-center gap-3 text-sm theme-text-secondary">
              <span>No lines were extracted for this section.</span>
              <button type="button" onClick={() => addLine(sectionIndex)} className="theme-text-secondary theme-text-hover">Add a line</button>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

export default function PrepareDrawer({ onClose, jobData, isApplied = false, onMarkApplied }) {
  const { isDemoMode, demoProfile, demoResumes } = useApp();
  const [activeStep, setActiveStep] = useState('resume');
  const [outreachTab, setOutreachTab] = useState('email');
  const [loading, setLoading] = useState(false);
  const [tailorResult, setTailorResult] = useState(null);
  const [tailorAnalysis, setTailorAnalysis] = useState(null);
  const [baseResume, setBaseResume] = useState(null);
  const [baseUploading, setBaseUploading] = useState(false);
  const [baseUploadError, setBaseUploadError] = useState('');
  const [geminiConsent, setGeminiConsent] = useState(false);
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

  const job = jobData || {};
  const jobKey = job.application_url || `${job.company_name || 'company'}:${job.id || job.job_id || job.title || 'job'}`;
  const pdfResumes = (availableResumes || []).filter((resume) => String(resume.file_type || '').toLowerCase() === 'pdf');
  const selectedResume = pdfResumes.find((resume) => String(resume.id) === String(selectedResumeId));
  const postContact =
    job.recruiter_contact ||
    extractRecruiterContactFromPost(job.full_description || job.description || '', job.recruiter_email);
  const apolloSearchHref = String(job.company_name || '').trim()
    ? `https://app.apollo.io/#/people?qKeywords=${encodeURIComponent(String(job.company_name).trim())}`
    : null;

  useEffect(() => {
    if (!job.title) return;
    setActiveStep('resume');
    setOutreachTab('email');
    setTailoredResult(null);
    setTailoredText('');
    setVerifiedStructure(null);
    setTailorAnalysis(null);
    setGeminiConsent(false);
    setConfirmedKeywords([]);
    setTailoringError('');
    setAcceptedResume(null);
    setBaseUploadError('');

    const baseDrafts = buildOutreachDrafts(demoProfile, job);
    setEmailSubject(baseDrafts.email_subject);
    setEmailBody(baseDrafts.email_body);
    setEmailRecipient(job.recruiter_contact?.email || job.recruiter_email || '');
    draftOverrideRef.current = false;
    setSelectedResumeId('');
    setSendStatus(null);
    setSendConfirmOpen(false);
    setEmailSendError('');
    setLiShort(baseDrafts.linkedin_short);
    setLiMessage(baseDrafts.linkedin_message);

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
          setTailorResult({ has_resume: false, message: 'Upload a base resume to tailor it for this job.' });
        } else {
          const analyzed = await candidateAPI.analyzeResumeForJob(jobPayload);
          if (cancelled) return;
          setTailorAnalysis(analyzed.data);
          setVerifiedStructure(analyzed.data?.structured_resume || null);
          setStructureStatus(analyzed.data?.structure_status || 'manual_review');
          setTailoringError(analyzed.data?.parse_error || (analyzed.data?.structure_errors?.length ? analyzed.data.structure_errors.join(' ') : ''));
          setTailorResult({ has_resume: true, plain_text: analyzed.data?.original_text || '' });
        }
      } catch {
        if (!cancelled) {
          setTailorResult({
            has_resume: false,
            message: 'Upload a DOCX or text-based PDF base resume (5 MB max) to tailor it for this job.',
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
  }, [job.application_url, job.title, isDemoMode, demoResumes.length]);

  useEffect(() => {
    if (!job.title) return undefined;
    let cancelled = false;
    setGeminiConsent(false);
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
        if (status?.status === 'sent') setSendStatus(status);
      })
      .catch(() => {
        if (!cancelled) setDraftMessage('Could not load saved email settings.');
      })
      .finally(() => {
        if (!cancelled) {
          setGmailStatusLoading(false);
        }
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
    candidateAPI.downloadResume(Number(selectedResumeId))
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
      setTailoringError(analysis.data?.parse_error || (analysis.data?.structure_errors?.length ? analysis.data.structure_errors.join(' ') : ''));
      setTailorResult({ has_resume: true, plain_text: analysis.data?.original_text || '' });
      setConfirmedKeywords([]);
      toast.success('Base resume uploaded and parsed');
    } catch (error) {
      setBaseUploadError(error.response?.data?.detail || 'Could not upload this resume.');
    } finally {
      setBaseUploading(false);
    }
  };

  const generateResume = async () => {
    if (!verifiedStructure || !Array.isArray(verifiedStructure.sections)) {
      setTailoringError('Review the extracted resume sections before generating.');
      return;
    }
    setTailoringBusy(true);
    setTailoringError('');
    setTailoredResult(null);
    setAcceptedResume(null);
    try {
      const response = await candidateAPI.generateTailoredResume({
        ...getTailoringJobPayload(),
        confirmed_keywords: confirmedKeywords,
        consent: geminiConsent,
        verified_structure: verifiedStructure,
      });
      setTailoredResult(response.data);
      setTailoredText(response.data?.tailored_text || '');
    } catch (error) {
      const detail = error.response?.data?.detail;
      const message = error.code === 'ECONNABORTED'
        ? 'Gemini is taking longer than expected. Try again; your base resume is unchanged.'
        : detail || error.message || 'Request failed.';
      setTailoringError(`${message} Your base resume is unchanged.`);
    } finally {
      setTailoringBusy(false);
    }
  };

  const verifyResumeStructureWithGemini = async () => {
    setVerificationBusy(true);
    setTailoringError('');
    try {
      const response = await candidateAPI.analyzeResumeForJob({ ...getTailoringJobPayload(), consent: true });
      const result = response.data || {};
      setTailorAnalysis(result);
      setVerifiedStructure(result.structured_resume || null);
      setStructureStatus(result.structure_status || 'manual_review');
      const validationMessage = result.parse_error || (result.structure_errors?.length ? result.structure_errors.join(' ') : '');
      setTailoringError(validationMessage ? `${validationMessage} Review the local extracted sections below, or retry verification.` : '');
      if (result.structure_status === 'verified') toast.success('PDF structure verified. Review it before tailoring.');
    } catch (error) {
      setStructureStatus('manual_review');
      const timedOut = error.code === 'ECONNABORTED' || error.response?.status === 504;
      setTailoringError(timedOut
        ? 'PDF verification timed out. Your local extraction is available below; retry verification when ready.'
        : error.response?.data?.detail || 'Could not verify this PDF. Review and correct the extracted sections.');
    } finally {
      setVerificationBusy(false);
    }
  };

  const acceptTailoredVersion = async () => {
    setTailoringBusy(true);
    setTailoringError('');
    try {
      const response = await candidateAPI.acceptTailoredResume({
        structure: tailoredResult?.tailored_structure,
        source_structure: tailoredResult?.original_structure,
        confirmed_keywords: confirmedKeywords,
        target_job: { company_name: job.company_name || '', title: job.title || '' },
      });
      const accepted = response.data?.resume;
        if (!accepted?.id) throw new Error('The server did not return the saved resume. Please try again.');
      setAcceptedResume(accepted);
      setAvailableResumes((items) => [accepted, ...items.filter((item) => item.id !== accepted.id)]);
      setSelectedResumeId(String(accepted.id));
      toast.success('Accepted resume saved. It is selected as the email attachment.');
    } catch (error) {
      const message = error.response?.data?.detail
        || (error.code === 'ECONNABORTED'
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
      const response = await candidateAPI.exportTailoredDocx({
        structure: tailoredResult?.tailored_structure,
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

  const mailtoHref = emailRecipient || postContact?.email
    ? `mailto:${encodeURIComponent(emailRecipient || postContact.email)}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`
    : null;

  const connectGmail = async () => {
    try {
      const response = await emailAPI.connectGmail();
      window.location.assign(response.data.authorization_url);
    } catch (error) {
      setEmailSendError(error.response?.data?.detail || 'Could not start Google sign-in. Check the backend OAuth settings.');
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
        localStorage.setItem(`recruitos_email_draft_${encodeURIComponent(jobKey)}`, JSON.stringify(payload));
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
      setEmailSendError(error.response?.data?.detail || 'Email could not be sent. Your draft is still here.');
      if (error.response?.status === 502 && String(error.response?.data?.detail || '').includes('Check Sent')) {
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
        job_key: job.application_url || `${job.company_name || 'company'}:${job.id || job.job_id || job.title || 'job'}`,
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

  return (
    <main className="mx-auto w-full max-w-5xl min-w-0 space-y-8 pb-12">
      <header className="space-y-3 border-b border-line pb-6">
        <button type="button" onClick={onClose} className="inline-flex items-center gap-2 text-sm theme-text-secondary theme-text-hover">
          <span aria-hidden="true">&#8592;</span> Back
        </button>
        <div className="flex items-center gap-3">
          <CompanyAvatar name={job.company_name || 'Company'} logo={job.logo} />
          <div className="min-w-0">
            <p className="text-sm theme-text-secondary truncate">{job.company_name || 'Selected company'}</p>
            <h1 className="font-display text-2xl font-bold leading-tight theme-text-primary sm:text-3xl">{job.title || 'Prepare your application'}</h1>
          </div>
        </div>
        <p className="text-sm theme-text-secondary">Nothing is sent without your confirmation.</p>
      </header>

      <nav aria-label="Application steps" className="grid grid-cols-3 gap-2 border-b border-line pb-4">
        {[
          { id: 'resume', label: 'Resume' },
          { id: 'outreach', label: 'Outreach' },
          { id: 'apply', label: 'Apply' },
        ].map((step, index) => (
          <button key={step.id} type="button" onClick={() => setActiveStep(step.id)} aria-current={activeStep === step.id ? 'step' : undefined}
            className={`flex items-center gap-2 py-2 text-left text-sm ${activeStep === step.id ? 'font-semibold theme-text-primary' : 'theme-text-secondary theme-text-hover'}`}>
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs ${activeStep === step.id ? 'theme-active' : 'theme-bg-raised theme-text-secondary'}`}>{index + 1}</span>
            {step.label}
          </button>
        ))}
      </nav>

      {activeStep === 'resume' && (
        <section aria-label="Resume step" className="min-w-0 space-y-5">
          <div className="space-y-3">
                  {loading ? (
                    <div role="status" className="flex items-center gap-3 border-b border-line py-5 text-sm theme-text-secondary">
                      <span aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-line border-t-line-strong" />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium theme-text-primary">Preparing your resume review</p>
                        <p className="mt-1 text-xs">Checking your saved file and extracting job keywords. Your source file stays unchanged.</p>
                      <div className="mt-3 h-1 overflow-hidden rounded-full theme-bg-raised"><div className="h-full w-1/3 animate-pulse rounded-full theme-bg-strong" /></div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="border-b border-line py-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold theme-text-primary">{baseResume ? 'Base resume' : 'Choose a base resume'}</p>
                            <p className="mt-1 truncate text-[11px] theme-text-secondary">
                              {baseResume ? `${baseResume.file_name} · ${(baseResume.size_bytes / (1024 * 1024)).toFixed(2)} MB · reusable across jobs` : 'DOCX or PDF, up to 5 MB. Stored encrypted.'}
                            </p>
                          </div>
                          <label className={`btn-secondary inline-flex cursor-pointer items-center gap-1.5 px-3 py-2 text-xs ${baseUploading || isDemoMode ? 'pointer-events-none opacity-50' : ''}`}>
                            <Upload className="h-3.5 w-3.5" /> {baseUploading ? 'Uploading…' : baseResume ? 'Replace' : 'Upload base resume'}
                            <input type="file" accept=".docx,.pdf" className="hidden" disabled={baseUploading || isDemoMode} onChange={uploadBaseResume} />
                          </label>
                        </div>
                        {isDemoMode && <p className="mt-2 text-[10px] theme-text-secondary">Sign in to securely upload and tailor a base resume.</p>}
                        {baseUploadError && <p role="alert" className="mt-2 text-xs theme-text-secondary">{baseUploadError}</p>}
                      </div>

                      {tailorResult?.has_resume && tailorAnalysis && (
                        <>
                          <div className="space-y-4 border-b border-line pb-5">
                            <div>
                              <h3 className="text-base font-semibold theme-text-primary">Review extracted resume</h3>
                              <p className="mt-1 text-sm theme-text-secondary">Check the readable sections below. Correct anything the parser missed before generating.</p>
                            </div>
                            <ReadableResumeEditor structure={verifiedStructure} onChange={setVerifiedStructure} />
                          </div>
                          <div className="flex items-baseline gap-3 border-b border-line py-4">
                            <span className="font-display text-3xl font-bold theme-text-secondary">{tailorAnalysis.score_before}%</span>
                            <div>
                              <p className="text-sm font-semibold theme-text-primary">Estimated keyword match</p>
                              <p className="mt-0.5 text-xs theme-text-secondary">Share of relevant job keywords found in your source resume.</p>
                            </div>
                          </div>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="border-b border-line py-4">
                              <p className="mb-2 text-[10px] font-mono uppercase tracking-wider theme-text-secondary">Matched</p>
                              <div className="flex flex-wrap gap-1.5">
                                {(tailorAnalysis.matched || []).length ? tailorAnalysis.matched.map((word) => <span key={word} className="rounded-full border border-line theme-bg-raised px-2 py-1 text-[10px] theme-text-secondary">{word}</span>) : <span className="text-xs theme-text-secondary">No matches yet.</span>}
                              </div>
                            </div>
                            <div className="border-b border-line py-4">
                              <p className="mb-2 text-[10px] font-mono uppercase tracking-wider theme-text-secondary">Missing</p>
                              <div className="space-y-1.5">
                                {(tailorAnalysis.missing || []).length ? tailorAnalysis.missing.map(({ keyword, confirmable_skill }) => (
                                  <label key={keyword} className="flex items-start gap-2 text-[11px] theme-text-secondary">
                                    {confirmable_skill && <input type="checkbox" checked={confirmedKeywords.includes(keyword)} onChange={(event) => setConfirmedKeywords((items) => event.target.checked ? [...items, keyword] : items.filter((item) => item !== keyword))} />}
                                    <span>{keyword}{confirmable_skill ? ' · confirm you have this skill to include it' : ''}</span>
                                  </label>
                                )) : <span className="text-xs theme-text-secondary">No missing keywords.</span>}
                              </div>
                            </div>
                          </div>

                          {tailorAnalysis.gemini_available && (
                            <label className="flex items-start gap-2 border-b border-line py-4 text-[11px] theme-text-secondary">
                              <input type="checkbox" checked={geminiConsent} onChange={(event) => setGeminiConsent(event.target.checked)} />
                              <span>I consent to send my resume PDF, including my name and contact details, to Google Gemini to extract its structure. If I later tailor it, the resume text and job description will be sent, with my name, email and phone removed.</span>
                            </label>
                          )}
                          {verificationBusy && <p role="status" className="text-sm theme-text-secondary">Reading the PDF and checking its sections.</p>}
                          <div className="flex flex-wrap items-center gap-2">
                            {tailorAnalysis.gemini_available && structureStatus === 'manual_review' && (
                              <button type="button" disabled={tailoringBusy || verificationBusy || !geminiConsent} onClick={verifyResumeStructureWithGemini} className="btn-secondary px-4 py-2 text-xs disabled:opacity-50">
                                {verificationBusy ? 'Reading PDF...' : 'Retry PDF verification'}
                              </button>
                            )}
                            {structureStatus === 'consent_required' ? (
                              <>
                              <button type="button" disabled={tailoringBusy || verificationBusy || !geminiConsent} onClick={verifyResumeStructureWithGemini} className="btn-primary px-4 py-2 text-xs disabled:opacity-50">
                                {verificationBusy ? 'Reading PDF...' : 'Extract & verify PDF'}
                              </button>
                              <button type="button" disabled={tailoringBusy || verificationBusy} onClick={() => setStructureStatus('manual_review')} className="btn-secondary px-4 py-2 text-xs disabled:opacity-50">
                                Review local extraction instead
                              </button>
                              </>
                            ) : (
                              <button type="button" disabled={tailoringBusy || verificationBusy} onClick={generateResume} className="btn-primary px-4 py-2 text-xs disabled:opacity-50">
                                {tailoringBusy ? 'Preparing...' : tailorAnalysis.gemini_available ? 'Generate tailored version' : 'Generate keyword-only version'}
                              </button>
                            )}
                            {structureStatus === 'verified' && <span className="text-[10px] theme-text-secondary">PDF structure passed section, date and number checks.</span>}
                            {tailoredResult?.notice && <span className="text-[11px] theme-text-secondary">{tailoredResult.notice}</span>}
                          </div>
                          {tailoringError && <p role="alert" className="text-xs theme-text-secondary">{tailoringError}</p>}
                          {tailoredResult && (
                            <>
                              <div className="grid gap-3 lg:grid-cols-2">
                                <div className="space-y-1">
                                  <label className="label-clean">Original resume</label>
                                  <textarea readOnly rows={16} value={tailoredResult.original_text || tailorAnalysis.original_text || ''} className="input-clean h-80 resize-y font-mono text-[11px] leading-relaxed" />
                                </div>
                                <div className="space-y-1">
                                  <label htmlFor="tailored-resume-text" className="label-clean">New version · editable</label>
                                  <textarea id="tailored-resume-text" readOnly rows={16} value={tailoredText} className="input-clean h-80 resize-y font-mono text-[11px] leading-relaxed" />
                                </div>
                              </div>
                              {acceptedResume ? (
                                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line theme-bg-raised p-3">
                                  <span className="mr-auto text-xs theme-text-secondary">Accepted. The PDF is selected for the Email Draft attachment.</span>
                                  <button type="button" onClick={downloadAcceptedDocx} disabled={exportingDocx} className="btn-secondary px-3 py-2 text-xs"><Download className="h-3.5 w-3.5" /> {exportingDocx ? 'Exporting…' : 'Export DOCX'}</button>
                                  <button type="button" onClick={downloadAcceptedPdf} className="btn-secondary px-3 py-2 text-xs"><Download className="h-3.5 w-3.5" /> Export PDF</button>
                                </div>
                              ) : (
                                <div className="flex flex-wrap gap-2">
                                  <button type="button" disabled={tailoringBusy || !tailoredResult?.tailored_structure} onClick={acceptTailoredVersion} className="btn-primary px-4 py-2 text-xs disabled:opacity-50">Accept version</button>
                                  <button type="button" disabled={tailoringBusy} onClick={() => { setTailoredResult(null); setTailoredText(''); setAcceptedResume(null); }} className="btn-secondary px-4 py-2 text-xs">Reject version</button>
                                </div>
                              )}
                            </>
                          )}
                        </>
                      )}
                      {!tailorResult?.has_resume && !loading && <p className="text-xs theme-text-secondary">Upload a DOCX or PDF base resume (5 MB max) to see job keywords and tailor it.</p>}
                      {tailorResult?.has_resume && !tailorAnalysis && !isDemoMode && baseResume && <p className="text-xs theme-text-secondary">Replace the current file with a text-readable DOCX or PDF no larger than 5 MB.</p>}
                    </>
                  )}
                </div>
        </section>
      )}

      {activeStep === 'outreach' && (
        <section aria-label="Outreach step" className="min-w-0 space-y-6">
          <div className="space-y-3 border-b border-line pb-5">
            <div>
              <h2 className="font-display text-xl font-semibold theme-text-primary">Recruiter contact</h2>
              <p className="mt-1 text-sm theme-text-secondary">Use a contact from the job post, the company's public pages, or Apollo.</p>
            </div>
            {/* Recruiter Contact */}
              <div className="border-b border-line py-4 text-sm">
                <p className="font-mono text-[10px] uppercase tracking-wider theme-text-secondary mb-1">
                  Recruiter contact
                </p>
                {postContact ? (
                  <div className="flex flex-wrap items-center gap-3 theme-text-primary">
                    {postContact.email && (
                      <span className="inline-flex items-center gap-1.5 break-all">
                        <Mail className="h-3.5 w-3.5 theme-text-secondary shrink-0" />
                        {postContact.email}
                      </span>
                    )}
                    {postContact.linkedin && (
                      <a
                        href={postContact.linkedin}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 theme-text-secondary hover:underline"
                      >
                        <Linkedin className="h-3.5 w-3.5" /> LinkedIn profile
                      </a>
                    )}
                  </div>
                ) : (
                  <p className="inline-flex items-center gap-1.5 theme-text-secondary">
                    <UserX className="h-3.5 w-3.5 theme-text-secondary" />
                    No recruiter contact listed in this job post.
                  </p>
                )}
                <p className="mt-2 text-[10px] theme-text-secondary">We never guess. We only check the company's own public pages.</p>
                <button
                  type="button"
                  onClick={findRecruiterContact}
                  disabled={contactLoading || !job.application_url || isDemoMode}
                  className="btn-secondary mt-3 py-2 px-3 text-xs disabled:opacity-50"
                  title={isDemoMode ? 'Sign in to check company pages' : undefined}
                >
                  {contactLoading ? 'Checking company pages…' : 'Find recruiter contact'}
                </button>
                {apolloSearchHref && (
                  <div className="mt-3">
                    <a
                      href={apolloSearchHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary inline-flex py-2 px-3 text-xs"
                    >
                      Find recruiters on Apollo <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <p className="mt-1 text-[10px] theme-text-secondary">Opens Apollo. Login required.</p>
                    <div className="mt-2 flex gap-2">
                      <input
                        aria-label="Add recruiter email"
                        type="email"
                        value={manualEmail}
                        onChange={(event) => setManualEmail(event.target.value)}
                        placeholder="Add recruiter email"
                        className="min-w-0 flex-1 rounded-lg border border-line theme-bg-raised px-3 py-2 theme-text-primary placeholder:theme-text-secondary"
                      />
                      <button
                        type="button"
                        disabled={!manualEmail.trim() || Boolean(contactSaving)}
                        onClick={() => confirmContact(null, true)}
                        className="btn-secondary px-3 py-2 disabled:opacity-50"
                      >
                        {contactSaving === manualEmail.trim() ? 'Saving…' : 'Save'}
                      </button>
                    </div>
                  </div>
                )}
                {contactError && <p role="alert" className="mt-2 theme-text-secondary">{contactError}</p>}
                {contactItems?.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {contactItems.map((item) => (
                      <div key={`${item.email}-${item.source_url}`} className="border-b border-line py-3 theme-text-primary">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="break-all font-semibold">{item.email} <span className="font-normal theme-text-secondary">· {item.label}</span></p>
                            <a className="block truncate theme-text-secondary hover:underline" href={item.source_url} target="_blank" rel="noreferrer">{item.source_url}</a>
                            <p className="mt-0.5 text-[10px] theme-text-secondary">Fetched {new Date(item.fetched_at).toLocaleString()}</p>
                          </div>
                          <button type="button" disabled={Boolean(contactSaving)} onClick={() => confirmContact(item)} className="btn-primary shrink-0 px-3 py-1.5 text-xs">
                            {contactSaving === item.email ? 'Saving…' : 'Confirm & save'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {contactItems?.length === 0 && (
                  <div className="mt-3 space-y-2">
                    <p className="theme-text-secondary">No public recruiter email found.</p>
                  </div>
                )}
              </div>
          </div>
          <div className="flex gap-6 border-b border-line" role="tablist" aria-label="Outreach draft type">
            <button type="button" role="tab" aria-selected={outreachTab === 'email'} onClick={() => setOutreachTab('email')} className={`pb-3 text-sm ${outreachTab === 'email' ? 'border-b-2 border-accent font-semibold theme-text-primary' : 'theme-text-secondary'}`}>Email</button>
            <button type="button" role="tab" aria-selected={outreachTab === 'linkedin'} onClick={() => setOutreachTab('linkedin')} className={`pb-3 text-sm ${outreachTab === 'linkedin' ? 'border-b-2 border-accent font-semibold theme-text-primary' : 'theme-text-secondary'}`}>LinkedIn</button>
          </div>
          {outreachTab === 'email' && (
            <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-4">
                    <div>
                      <p className="text-xs font-semibold theme-text-primary">{gmailConnected ? 'Gmail connected' : 'Gmail not connected'}</p>
                      <p className="mt-0.5 text-[10px] theme-text-secondary">Send from your Gmail only after you review and confirm.</p>
                    </div>
                    {gmailConnected ? (
                      <button type="button" onClick={disconnectGmail} className="btn-secondary px-3 py-1.5 text-xs">Disconnect Gmail</button>
                    ) : (
                      <button type="button" disabled={gmailStatusLoading || isDemoMode} onClick={connectGmail} className="btn-secondary px-3 py-1.5 text-xs disabled:opacity-50">
                        {gmailStatusLoading ? 'Checking…' : 'Connect Gmail'}
                      </button>
                    )}
                  </div>
                  <div>
                    <label htmlFor="draft-recipient" className="label-clean">To (draft only)</label>
                    <input
                      id="draft-recipient"
                      type="email"
                      value={emailRecipient}
                      onChange={(e) => setEmailRecipient(e.target.value)}
                      placeholder="Paste or save a recruiter email"
                      className="input-clean text-xs"
                    />
                  </div>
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
                  <div className="border-b border-line py-4 space-y-2">
                    <label htmlFor="draft-resume" className="label-clean">PDF attachment</label>
                    <div className="flex gap-2">
                      <select
                        id="draft-resume"
                        value={selectedResumeId}
                        onChange={(event) => setSelectedResumeId(event.target.value)}
                        className="input-clean min-w-0 flex-1 text-xs"
                      >
                        <option value="">No attachment</option>
                        {pdfResumes.map((resume) => <option key={resume.id} value={resume.id}>{resume.file_name || `Resume ${resume.id}`}</option>)}
                      </select>
                      {selectedResumeId && <button type="button" onClick={() => setSelectedResumeId('')} className="btn-secondary px-3 py-2 text-xs">Remove</button>}
                    </div>
                    {selectedResume && (
                      <div className="overflow-hidden rounded-lg border border-line">
                        {resumePreviewUrl ? (
                          <iframe title="Resume PDF preview" src={resumePreviewUrl} className="h-52 w-full theme-bg-surface" />
                        ) : <p className="p-3 text-xs theme-text-secondary">{resumePreviewError || 'Loading PDF preview…'}</p>}
                      </div>
                    )}
                    {pdfResumes.length === 0 && <p className="text-[11px] theme-text-secondary">Upload a PDF resume to attach it.</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <CopyBtn text={`Subject: ${emailSubject}\n\n${emailBody}`} label="Copy email" />
                    <button type="button" onClick={saveEmailDraft} disabled={draftSaving} className="btn-secondary py-1.5 px-3 text-xs disabled:opacity-50">
                      {draftSaving ? 'Saving…' : 'Save draft'}
                    </button>
                    {gmailConnected ? (
                      <button
                        type="button"
                        disabled={!emailRecipient.trim() || !emailSubject.trim() || !emailBody.trim() || emailSending || ['sent', 'sending', 'uncertain'].includes(sendStatus?.status)}
                        onClick={() => { setEmailSendError(''); setSendConfirmOpen(true); }}
                        className="btn-primary py-1.5 px-3 text-xs disabled:opacity-50"
                      >
                        Review and send
                      </button>
                    ) : mailtoHref && sendStatus?.status !== 'sent' && (
                      <a href={mailtoHref} className="btn-secondary py-1.5 px-3 text-xs">
                        <Mail className="h-3.5 w-3.5" /> Open in mail app (no attachment)
                      </a>
                    )}
                  </div>
                  {draftMessage && <p role="status" className="text-[11px] theme-text-secondary">{draftMessage}</p>}
                  {emailSendError && <p role="alert" className="text-xs theme-text-secondary">{emailSendError}</p>}
                  {sendStatus?.status === 'sent' && <p role="status" className="text-xs theme-text-secondary">This job was already emailed. Sent {sendStatus.sent_at ? new Date(sendStatus.sent_at).toLocaleString() : ''}</p>}
                  {sendStatus?.status === 'uncertain' && <p role="alert" className="text-xs theme-text-secondary">Gmail delivery could not be confirmed. Check Gmail Sent before taking any further action.</p>}
                  {sendStatus?.status === 'sending' && <p role="status" className="text-xs theme-text-secondary">A send for this job is in progress.</p>}
                  <p className="text-[11px] theme-text-secondary">
                    Nothing is sent without your confirmation.
                  </p>
                  {sendConfirmOpen && (
                    <div className="fixed inset-0 z-[70] flex items-center justify-center theme-overlay p-4" role="dialog" aria-modal="true" aria-labelledby="send-confirm-title">
                      <div className="w-full max-w-lg space-y-3 rounded-xl border border-line theme-bg-surface p-5">
                        <h3 id="send-confirm-title" className="font-display text-lg font-bold theme-text-primary">Review and send</h3>
                        <div className="space-y-2 border-b border-line py-4 text-xs theme-text-primary">
                          <p className="break-all"><strong>To:</strong> {emailRecipient}</p>
                          <p className="break-words"><strong>Subject:</strong> {emailSubject}</p>
                          <div><strong>Body:</strong><pre className="mt-1 whitespace-pre-wrap font-sans">{emailBody}</pre></div>
                          <p><strong>Attachment:</strong> {selectedResume ? selectedResume.file_name : 'None'}</p>
                        </div>
                        <p className="text-[11px] theme-text-secondary">This sends one email now from your connected Gmail account.</p>
                        <div className="flex justify-end gap-2">
                          <button type="button" disabled={emailSending} onClick={() => setSendConfirmOpen(false)} className="btn-secondary px-3 py-2 text-xs">Back to draft</button>
                          <button type="button" disabled={emailSending} onClick={sendConfirmedEmail} className="btn-primary px-3 py-2 text-xs disabled:opacity-50">{emailSending ? 'Sending…' : 'Send email'}</button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
          )}
          {outreachTab === 'linkedin' && (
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
        </section>
      )}

      {activeStep === 'apply' && (
        <section aria-label="Apply step" className="max-w-2xl space-y-6">
          <div>
            <h2 className="font-display text-xl font-semibold theme-text-primary">Apply on the company site</h2>
            <p className="mt-2 text-sm leading-6 theme-text-secondary">Review your resume and outreach, then complete the application directly with the employer.</p>
          </div>
          {job.application_url ? (
            <a href={job.application_url} target="_blank" rel="noopener noreferrer" className="btn-primary inline-flex">
              Open official apply page <ExternalLink className="h-4 w-4" />
            </a>
          ) : <p className="text-sm theme-text-secondary">This job does not have an official apply link.</p>}
          {onMarkApplied && (
            <div className="border-t border-line pt-5">
              <button type="button" onClick={onMarkApplied} className={`inline-flex items-center gap-2 text-sm font-semibold ${isApplied ? 'theme-text-secondary' : 'theme-text-primary theme-text-hover'}`}>
                <Check className="h-4 w-4" /> {isApplied ? 'Marked as applied' : 'Mark as applied'}
              </button>
              <p className="mt-1 text-xs theme-text-secondary">This only updates your tracking status. It does not submit the application.</p>
            </div>
          )}
        </section>
      )}
    </main>
  );
}

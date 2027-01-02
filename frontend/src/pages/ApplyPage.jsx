import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft } from 'lucide-react';
import PrepareDrawer from '../components/PrepareDrawer';
import { useApp, normalizeJobKey } from '../context/AppContext';

function jobFromSaved(item) {
  if (!item) return null;
  return {
    id: item.job_id || item.id,
    company_name: item.company_name,
    title: item.job_title,
    location: item.location,
    work_type: item.work_type,
    required_skills: item.required_skills || [],
    description: item.description_excerpt || '',
    full_description: item.full_description || item.description_excerpt || '',
    recruiter_contact: item.recruiter_contact || null,
    application_url: item.application_url,
    match_score: item.match_score,
  };
}

export default function ApplyPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { demoApplications, updateDemoApplicationStatus } = useApp();
  const state = location.state || {};
  const savedItem = demoApplications.find((item) =>
    (state.savedId && String(item.id) === String(state.savedId)) ||
    (state.job?.application_url && item.application_url === state.job.application_url) ||
    (state.job && normalizeJobKey({ application_url: item.application_url, company_name: item.company_name, title: item.job_title }) === normalizeJobKey(state.job))
  );
  const job = state.job || jobFromSaved(savedItem);

  const close = () => navigate(state.from || '/swipe');
  const markApplied = async () => {
    if (!savedItem) return;
    const nextStatus = savedItem.status === 'applied' ? 'saved' : 'applied';
    try {
      await updateDemoApplicationStatus(savedItem.id, nextStatus);
      toast.success(nextStatus === 'applied' ? 'Status updated to Applied' : 'Status updated to Saved');
    } catch (error) {
      toast.error(error?.response?.data?.detail || error?.message || 'Could not update application status.');
    }
  };

  if (!job) {
    return (
      <div className="mx-auto max-w-3xl py-12">
        <Link to="/swipe" className="inline-flex items-center gap-2 text-sm theme-text-secondary theme-text-hover">
          <ArrowLeft className="h-4 w-4" /> Back to Discover
        </Link>
        <h1 className="mt-8 font-display text-3xl font-bold theme-text-primary">Choose a job to apply for</h1>
        <p className="mt-3 text-sm theme-text-secondary">Open a role from Discover or Saved to prepare your resume and outreach.</p>
      </div>
    );
  }

  return (
    <PrepareDrawer
      jobData={job}
      isApplied={savedItem?.status === 'applied'}
      onClose={close}
      onMarkApplied={savedItem ? markApplied : undefined}
    />
  );
}

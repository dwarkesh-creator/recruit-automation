import { Link } from 'react-router-dom';
import { FileText, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import EmptyState from '../components/shared/EmptyState';

export default function Resume() {
  const { demoResumes } = useApp();
  const active = demoResumes?.[0] || null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#111827]">Resume</h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Manage your active resume and versions. Full Resume workspace comes next after review.
        </p>
      </div>

      {active ? (
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] text-[#C2410C]">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#111827]">{active.file_name}</p>
              <p className="text-xs text-[#6B7280]">Active resume · {demoResumes.length} version{demoResumes.length === 1 ? '' : 's'}</p>
            </div>
          </div>
          <Link to="/profile" className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] hover:bg-[#F3F4F6]">
            Manage in Profile <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <EmptyState
          icon={FileText}
          title="No active resume yet"
          description="Upload a PDF or DOCX resume to unlock full tailoring and profile parsing."
          action={
            <Link to="/profile" className="rounded-lg bg-[#C2410C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#9A3412]">
              Upload in Profile
            </Link>
          }
        />
      )}
    </div>
  );
}

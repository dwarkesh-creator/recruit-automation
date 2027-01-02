import Badge from './Badge';

export const STATUS_LABELS = {
  saved: 'To apply',
  applied: 'Applied',
  shortlisted: 'Shortlisted',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Declined',
};

export const STATUS_OPTIONS = [
  { value: 'saved', label: 'To apply' },
  { value: 'applied', label: 'Applied' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'interview', label: 'Interview' },
  { value: 'offer', label: 'Offer' },
  { value: 'rejected', label: 'Declined' },
];

const STATUS_VARIANTS = {
  saved: 'neutral',
  applied: 'outline',
  shortlisted: 'selected',
  interview: 'warning',
  offer: 'selected',
  rejected: 'danger',
};

const BOARD_COLUMN_MAP = {
  saved: 'to_apply',
  applied: 'applied',
  shortlisted: 'interview',
  interview: 'interview',
  offer: 'offer',
  rejected: 'declined',
};

export function statusToBoardColumn(status) {
  return BOARD_COLUMN_MAP[status] || 'to_apply';
}

export default function StatusBadge({ status = 'saved', className = '', ...props }) {
  const label = STATUS_LABELS[status] || STATUS_LABELS.saved;
  const variant = STATUS_VARIANTS[status] || 'neutral';
  return (
    <Badge variant={variant} className={className} {...props}>
      {label}
    </Badge>
  );
}

export { StatusBadge };

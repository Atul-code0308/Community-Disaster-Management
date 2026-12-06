import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

/** Small "view all" link used in card headers. */
export function ViewAll({ to, label, children = 'View all' }: { to: string; label: string; children?: string }) {
  return <Link to={to} className="btn btn--ghost btn--sm" aria-label={label}>{children}<ArrowRight size={16} aria-hidden="true" /></Link>;
}

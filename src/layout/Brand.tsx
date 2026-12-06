import { Link } from 'react-router-dom';
import { TriangleAlert } from 'lucide-react';

export function Brand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link to="/" className="brand" onClick={onNavigate} aria-label="Community Alert Matrix — home">
      <span className="brand__mark" aria-hidden="true"><TriangleAlert size={20} strokeWidth={2.6} /></span>
      <span className="brand__name">Community Alert<br />&amp; Response Matrix</span>
    </Link>
  );
}

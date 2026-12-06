import { Link } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { EmptyState } from '@/components/ui';
import { PageContainer } from '@/layout/PageContainer';

export default function NotFoundPage() {
  return (
    <PageContainer title="Page not found">
      <EmptyState level={2} icon={<SearchX size={26} />} title="We couldn't find that page" description="The address may be wrong or the page may have moved." action={<Link className="btn btn--primary btn--md" to="/">Back to Dashboard</Link>} />
    </PageContainer>
  );
}

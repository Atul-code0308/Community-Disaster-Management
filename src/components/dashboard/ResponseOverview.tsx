import { ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui';
import { RESPONSE_STAGES } from '@/data/dashboardTypes';
import type { DashboardStats } from '@/lib/dashboard';
import { STAGE_META } from './meta';
import { PanelBody } from './PanelState';
import { ViewAll } from './ViewAll';

/** Reported → Verified → Assigned → Responding → On Site → Resolved, with a count (and bar) per stage. */
export function ResponseOverview({ stats, loading }: { stats: DashboardStats; loading?: boolean }) {
  const { counts, totalIncidents, awaitingAssignment, inField } = stats;
  const max = Math.max(1, ...RESPONSE_STAGES.map((s) => counts[s]));
  const resolvedPct = totalIncidents ? Math.round((counts.resolved / totalIncidents) * 100) : 0;
  return (
    <Card title="Response overview" description={loading ? undefined : `${totalIncidents} incidents logged · where each one stands`} actions={<ViewAll to="/response-matrix" label="Open the response matrix">Response matrix</ViewAll>}>
      <PanelBody loading={loading} rows={2} label="Loading response overview…">
      <ol className="pipeline">
        {RESPONSE_STAGES.map((s, idx) => {
          const meta = STAGE_META[s];
          const Icon = meta.icon;
          return (
            <li key={s} className={`pipeline__stage pipeline__stage--${meta.tone}`}>
              <span className="pipeline__head">
                <span className="pipeline__icon" aria-hidden="true"><Icon size={18} /></span>
                <span className="pipeline__label">{meta.label}</span>
              </span>
              <span className="pipeline__count" aria-label={`${counts[s]} incidents ${meta.label.toLowerCase()}`}>{counts[s]}</span>
              <span className="pipeline__bar" aria-hidden="true"><span style={{ width: `${Math.max(counts[s] ? 8 : 0, (counts[s] / max) * 100)}%` }} /></span>
              <span className="pipeline__hint">{meta.hint}</span>
              {idx < RESPONSE_STAGES.length - 1 && <ChevronRight className="pipeline__arrow" size={20} aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
      <ul className="pipeline-summary">
        <li><strong className={awaitingAssignment ? 'is-warn' : undefined}>{awaitingAssignment}</strong> awaiting a team</li>
        <li><strong>{inField}</strong> active in the field</li>
        <li><strong>{resolvedPct}%</strong> resolved</li>
      </ul>
      </PanelBody>
    </Card>
  );
}

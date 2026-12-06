import { ArrowDownRight, ArrowUpRight, ChartColumn, Minus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Card, EmptyState } from '@/components/ui';
import type { Change } from '@/lib/analyticsCore';
import { fmtMinutes } from '@/lib/analyticsCore';
import { MIN_SAMPLE, type ResponseStats } from '@/lib/coordinator';
import { PanelBody } from './PanelState';
import { ViewAll } from './ViewAll';

interface Props { stats: ResponseStats | null; loading?: boolean }

interface Row { label: string; hint: string; median: number | null; n: number; change: Change | null }

/**
 * Response and resolution figures for the last 7 days (simulated). A figure is only printed when there are enough
 * data points behind it; otherwise the row says so instead of showing a number that means nothing.
 */
export function ResponseStatsPanel({ stats, loading }: Props) {
  const rows: Row[] = stats ? [
    { label: 'Time to verify', hint: 'Report → coordinator confirms', median: stats.kpis.verify.median, n: stats.kpis.verify.n, change: stats.verifyChange },
    { label: 'Time to first team on site', hint: 'Report → team arrives', median: stats.kpis.respond.median, n: stats.kpis.respond.n, change: stats.respondChange },
    { label: 'Time to resolve', hint: 'Report → incident closed', median: stats.kpis.resolve.median, n: stats.kpis.resolve.n, change: stats.resolveChange },
  ] : [];
  return (
    <Card title="Response and resolution" actions={<ViewAll to="/analytics" label="Open Analytics">Analytics</ViewAll>}
      description={stats ? `Last ${stats.days} days · median times · demo data` : 'Last 7 days · demo data'}>
      <PanelBody loading={loading} rows={3} label="Loading statistics…">
        {!stats ? (
          <EmptyState icon={<ChartColumn size={26} />} title="No incidents in the last 7 days" description="Response times appear here once incidents have been reported and handled." />
        ) : (
          <>
            <ul className="rstats">
              {rows.map((r) => {
                const enough = r.median !== null && r.n >= MIN_SAMPLE;
                return (
                  <li key={r.label} className="rstats__row">
                    <div>
                      <p className="rstats__label">{r.label}</p>
                      <p className="rstats__hint">{r.hint}</p>
                    </div>
                    {enough ? (
                      <div className="rstats__val">
                        <strong>{fmtMinutes(r.median)}</strong>
                        <span>from {r.n} incidents</span>
                        {r.change && <ChangeNote c={r.change} />}
                      </div>
                    ) : (
                      <div className="rstats__val rstats__val--none"><strong>Not enough data</strong><span>needs {MIN_SAMPLE}+ incidents, has {r.n}</span></div>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="rstats__foot">
              <p><strong>{stats.incidents}</strong> incidents reported · <strong>{stats.resolved}</strong> resolved{stats.resolvedShare !== null && <> (<strong>{Math.round(stats.resolvedShare * 100)}%</strong>)</>}</p>
              <Badge tone="info" className="badge--sm">DEMO DATA</Badge>
            </div>
            <p className="rstats__link"><Link to="/analytics">See trends, hotspots and filters in Analytics</Link></p>
          </>
        )}
      </PanelBody>
    </Card>
  );
}

/** "12% faster than the week before": direction in words and an icon, colour only as reinforcement. */
function ChangeNote({ c }: { c: Change }) {
  if (c.tone === 'same') return <span className="rstats__chg"><Minus size={14} aria-hidden="true" />same as the week before</span>;
  const Icon = c.direction === 'up' ? ArrowUpRight : ArrowDownRight;
  const word = c.direction === 'down' ? 'faster' : 'slower';
  return <span className={`rstats__chg rstats__chg--${c.tone}`}><Icon size={14} aria-hidden="true" />{Math.round(c.pct)}% {word} than the week before</span>;
}

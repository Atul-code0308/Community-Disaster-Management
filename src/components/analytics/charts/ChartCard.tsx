import type { ReactNode } from 'react';
import { SearchX } from 'lucide-react';
import { Card, EmptyState } from '@/components/ui';

export interface ChartTable { caption: string; columns: string[]; rows: (string | number)[][] }

interface Props {
  title: string;
  description?: string;
  /** Legend or small summary shown above the chart. */
  legend?: ReactNode;
  /** Shown instead of the chart when there is nothing to plot. */
  empty?: boolean;
  /** Caption under the chart, e.g. how a metric is defined. */
  note?: ReactNode;
  /** Accessible, copyable alternative to the chart. */
  table?: ChartTable;
  className?: string;
  children: ReactNode;
}

/** Card shell for every analytics chart: title, legend, empty state, definition note and a "View as table" disclosure. */
export function ChartCard({ title, description, legend, empty, note, table, className, children }: Props) {
  return (
    <Card as="section" className={`chart-card ${className ?? ''}`} title={title} description={description}>
      {empty ? (
        <EmptyState icon={<SearchX size={24} aria-hidden="true" />} title="No data for these filters" description="Widen the date range or clear a filter to see this chart." />
      ) : (
        <>
          {legend}
          {children}
          {note && <p className="chart-card__note">{note}</p>}
          {table && (
            <details className="chart-table">
              <summary>View as table</summary>
              <div className="chart-table__scroll" tabIndex={0} role="region" aria-label={`${table.caption} (table)`}>
                <table>
                  <caption className="sr-only">{table.caption}</caption>
                  <thead><tr>{table.columns.map((c, i) => <th key={c} scope="col" className={i === 0 ? undefined : 'num'}>{c}</th>)}</tr></thead>
                  <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((v, j) => (j === 0 ? <th key={j} scope="row">{v}</th> : <td key={j} className="num">{v}</td>))}</tr>)}</tbody>
                </table>
              </div>
            </details>
          )}
        </>
      )}
    </Card>
  );
}

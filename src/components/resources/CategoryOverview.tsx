import { RESOURCE_CATEGORIES, type ResourceCategory, type ResourceView } from '@/data/resourceTypes';
import { cn } from '@/lib/cn';
import { CATEGORY_LABEL, categoryStats } from '@/lib/resourceCore';
import { CATEGORY_ICON } from './meta';

/** One tile per category: average utilisation and low-stock count. Tiles double as category filters. */
export function CategoryOverview({ list, active, onPick }: { list: ResourceView[]; active: ResourceCategory | 'all'; onPick: (c: ResourceCategory | 'all') => void }) {
  return (
    <section aria-label="Utilization by category" className="rm-cats">
      {RESOURCE_CATEGORIES.map((c) => {
        const st = categoryStats(list, c);
        const Icon = CATEGORY_ICON[c];
        const pct = Math.round(st.utilization * 100);
        if (st.lines === 0) return null;
        return (
          <button key={c} type="button" className={cn('rm-cat', active === c && 'is-active', st.low > 0 && 'has-low')} aria-pressed={active === c}
            onClick={() => onPick(active === c ? 'all' : c)}>
            <span className="rm-cat__top"><Icon size={18} aria-hidden="true" /><span className="rm-cat__name">{CATEGORY_LABEL[c]}</span></span>
            <span className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${CATEGORY_LABEL[c]} average utilization ${pct}%`}>
              <span className={`meter__fill meter__fill--${pct >= 85 ? 'high' : pct >= 60 ? 'warning' : 'info'}`} style={{ width: `${pct}%` }} />
            </span>
            <span className="rm-cat__foot">
              <span>{pct}% in use</span>
              <span>{st.lines} {st.lines === 1 ? 'line' : 'lines'}{st.low > 0 && <strong className="rm-cat__low"> · {st.low} low</strong>}</span>
            </span>
          </button>
        );
      })}
    </section>
  );
}

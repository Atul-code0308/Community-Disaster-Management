import { useState, type ReactNode } from 'react';
import { Check, Clock, Copy, Info, MapPin, Siren, Users } from 'lucide-react';
import { HAZARD_META, STAGE_META } from '@/components/dashboard/meta';
import { Badge, StatusBadge } from '@/components/ui';
import type { MapBlockedRoad, MapFacility, MapIncident, MapShelter, MapTeam, MapZone } from '@/data/mapTypes';
import { Link } from 'react-router-dom';
import { shelterAvailable } from '@/lib/dashboard';
import { clockTime, relativeTime } from '@/lib/time';
import type { Status } from '@/lib/status';
import { formatLatLng } from './featurePoint';
import { EVAC_ORDER, FACILITY_STATUS, LAYER_META, shelterTone, TEAM_STATUS, TEAM_TYPE_LABEL } from './mapMeta';

/* ───────── shared pieces ───────── */
function Facts({ children }: { children: ReactNode }) { return <dl className="facts">{children}</dl>; }
function Fact({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return <div className={wide ? 'facts__row facts__row--wide' : 'facts__row'}><dt>{label}</dt><dd>{children}</dd></div>;
}
function Section({ title, children, count }: { title: string; children: ReactNode; count?: number }) {
  return <section className="dsec"><h3 className="dsec__title">{title}{count !== undefined && <span className="dsec__count">{count}</span>}</h3>{children}</section>;
}

function CopyCoords({ p }: { p: { lat: number; lng: number } }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(formatLatLng(p)); setDone(true); window.setTimeout(() => setDone(false), 1800); } catch { setDone(false); }
  };
  return (
    <button type="button" className="btn btn--secondary btn--sm" onClick={copy}>
      {done ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      <span aria-live="polite">{done ? 'Coordinates copied' : 'Copy coordinates'}</span>
    </button>
  );
}

const RES_STATE: Record<MapIncident['requiredResources'][number]['state'], { label: string; tone: Status | 'neutral' }> = {
  assigned: { label: 'Assigned', tone: 'safe' }, requested: { label: 'Requested', tone: 'info' }, needed: { label: 'Needed', tone: 'high' },
};

/* ───────── incident ───────── */
export function IncidentDetails({ i, now }: { i: MapIncident; now: number }) {
  const resolved = i.stage === 'resolved';
  const stage = STAGE_META[i.stage];
  const Hazard = HAZARD_META[i.category].icon;
  return (
    <>
      <Facts>
        <Fact label="Incident ID"><span className="mono">{i.id}</span></Fact>
        <Fact label="Disaster type"><span className="inline-ico"><Hazard size={16} aria-hidden="true" />{i.type} <small>({HAZARD_META[i.category].label})</small></span></Fact>
        <Fact label="Severity">{resolved ? <StatusBadge status="safe" label={`Was ${i.severity}`} size="sm" /> : <StatusBadge status={i.severity} size="sm" />}</Fact>
        <Fact label="Current status"><StatusBadge status={stage.tone} label={stage.label} size="sm" /><small className="facts__sub">{i.note}</small></Fact>
        <Fact label="Location" wide><span className="inline-ico"><MapPin size={16} aria-hidden="true" />{i.location}</span><small className="facts__sub mono">{formatLatLng(i.position)}</small></Fact>
        <Fact label="Reported"><span className="inline-ico"><Clock size={16} aria-hidden="true" />{relativeTime(i.reportedAt, now)}</span><small className="facts__sub">at {clockTime(i.reportedAt)}</small></Fact>
        <Fact label="People affected"><span className="inline-ico"><Users size={16} aria-hidden="true" /><strong>{i.peopleAffected}</strong></span></Fact>
        <Fact label="Assigned team"><span className="inline-ico"><Siren size={16} aria-hidden="true" />{i.assignedTeam ?? <em className="muted">Not yet assigned</em>}</span></Fact>
        <Fact label="Reporter">{i.reporter.name}<small className="facts__sub">{i.reporter.channel}</small></Fact>
      </Facts>
      <Section title="Description"><p className="dtext">{i.description}</p></Section>
      <Section title="Required resources" count={i.requiredResources.length}>
        {i.requiredResources.length === 0 ? <p className="muted">{resolved ? 'No resources outstanding.' : 'None requested yet.'}</p> : (
          <ul className="reslist">{i.requiredResources.map((r) => (
            <li key={r.name}><span><strong>{r.quantity}×</strong> {r.name}</span><Badge tone={RES_STATE[r.state].tone}>{RES_STATE[r.state].label}</Badge></li>
          ))}</ul>
        )}
      </Section>
      <Section title="Timeline" count={i.timeline.length}>
        <ol className="timeline">
          {[...i.timeline].reverse().map((t, idx) => (
            <li key={t.label} className={idx === 0 ? 'is-latest' : undefined}>
              <span className="timeline__dot" aria-hidden="true" />
              <div><p className="timeline__label">{t.label}</p>{t.detail && <p className="timeline__detail">{t.detail}</p>}<p className="timeline__time">{clockTime(t.at)} · {relativeTime(t.at, now)}</p></div>
            </li>
          ))}
        </ol>
      </Section>
      <div className="dactions"><CopyCoords p={i.position} /></div>
    </>
  );
}

/* ───────── shelter ───────── */
export function ShelterDetails({ s }: { s: MapShelter }) {
  const tone = shelterTone(s);
  const free = shelterAvailable(s);
  const pct = s.capacity ? Math.min(100, Math.round((s.occupancy / s.capacity) * 100)) : 0;
  const med = { none: { label: 'No on-site medical', status: 'inactive' as Status }, basic: { label: 'Basic medical', status: 'info' as Status }, full: { label: 'Full medical', status: 'safe' as Status } }[s.medical.level];
  return (
    <>
      <div className="shelter-hero">
        <div className="shelter-hero__head"><StatusBadge status={tone.status} label={tone.label} /><span className="muted">{s.address}</span></div>
        <div className="meter meter--lg" role="meter" aria-valuemin={0} aria-valuemax={s.capacity} aria-valuenow={Math.min(s.occupancy, s.capacity)} aria-label={`Occupancy ${s.occupancy} of ${s.capacity}`}>
          <span className={`meter__fill meter__fill--${tone.status}`} style={{ width: `${pct}%` }} />
        </div>
        <dl className="bignums">
          <div><dt>Capacity</dt><dd>{s.capacity}</dd></div>
          <div><dt>Occupancy</dt><dd>{s.occupancy}<small>{pct}%</small></dd></div>
          <div className={free === 0 ? 'is-zero' : undefined}><dt>Available spaces</dt><dd>{free}</dd></div>
        </dl>
        {!s.open && s.standbyNote && <p className="note-line"><Info size={16} aria-hidden="true" />On standby · {s.standbyNote}</p>}
        {s.open && free === 0 && <p className="note-line note-line--crit"><Info size={16} aria-hidden="true" />Shelter is full. Direct people to the nearest open shelter.</p>}
      </div>
      <Section title="Facilities"><ul className="tags">{s.facilities.map((f) => <li key={f}>{f}</li>)}{s.features.includes('Pets allowed') && !s.facilities.includes('Pet area') && <li>Pets allowed</li>}</ul></Section>
      <Section title="Accessibility"><ul className="checks">{s.accessibility.map((a) => <li key={a}><Check size={16} aria-hidden="true" />{a}</li>)}</ul></Section>
      <Section title="Medical support"><p><StatusBadge status={med.status} label={med.label} size="sm" /></p><p className="dtext">{s.medical.summary}</p></Section>
      <div className="dactions"><CopyCoords p={s.position} /><Link to="/shelters" className="btn btn--secondary btn--md">Manage in Shelters</Link></div>
    </>
  );
}

/* ───────── everything else ───────── */
type Other = MapZone | MapFacility | MapTeam | MapBlockedRoad;
export function FeatureDetails({ f, now, incidentName }: { f: Other; now: number; incidentName: (id?: string) => string | undefined }) {
  switch (f.kind) {
    case 'flood_zone': case 'fire_zone': case 'evacuation_zone': case 'safe_zone':
      return (
        <>
          <Facts>
            <Fact label="Type">{LAYER_META[f.kind].label}</Fact>
            {f.severity && <Fact label="Severity"><StatusBadge status={f.severity} size="sm" /></Fact>}
            {f.kind === 'safe_zone' && <Fact label="Status"><StatusBadge status="safe" label="Safe to gather" size="sm" /></Fact>}
            {f.order && <Fact label="Order" wide><strong>{EVAC_ORDER[f.order]}</strong></Fact>}
            <Fact label="Updated">{relativeTime(f.updatedAt, now)}</Fact>
          </Facts>
          <Section title="What to know"><p className="dtext">{f.summary}</p><ul className="bullets">{f.facts.map((x) => <li key={x}>{x}</li>)}</ul></Section>
        </>
      );
    case 'hospital': case 'police': case 'fire_station':
      return (
        <>
          <Facts>
            <Fact label="Type">{LAYER_META[f.kind].label}</Fact>
            <Fact label="Status"><StatusBadge status={FACILITY_STATUS[f.status].status} label={FACILITY_STATUS[f.status].label} size="sm" /></Fact>
            <Fact label="Address" wide>{f.address}<small className="facts__sub mono">{formatLatLng(f.position)}</small></Fact>
          </Facts>
          <Section title="Current note"><p className="dtext">{f.note}</p></Section>
          <div className="dactions"><CopyCoords p={f.position} /></div>
        </>
      );
    case 'team':
      return (
        <>
          <Facts>
            <Fact label="Team type">{TEAM_TYPE_LABEL[f.teamType]}</Fact>
            <Fact label="Status"><StatusBadge status={TEAM_STATUS[f.status].active ? 'info' : 'inactive'} label={TEAM_STATUS[f.status].label} size="sm" /></Fact>
            <Fact label="Members">{f.members}</Fact>
            <Fact label="Assigned incident">{f.assignedIncidentId ? <><span className="mono">{f.assignedIncidentId}</span><small className="facts__sub">{incidentName(f.assignedIncidentId)}</small></> : <em className="muted">None</em>}</Fact>
          </Facts>
          <Section title="Current activity"><p className="dtext">{f.note}</p></Section>
        </>
      );
    case 'blocked_road':
      return (
        <>
          <Facts>
            <Fact label="Severity"><StatusBadge status={f.severity} size="sm" /></Fact>
            <Fact label="Closed since">{relativeTime(f.since, now)}</Fact>
            {f.incidentId && <Fact label="Linked incident" wide><span className="mono">{f.incidentId}</span><small className="facts__sub">{incidentName(f.incidentId)}</small></Fact>}
          </Facts>
          <Section title="Reason"><p className="dtext">{f.reason}</p></Section>
          <Section title="Detour"><p className="dtext">{f.detour}</p></Section>
        </>
      );
  }
}

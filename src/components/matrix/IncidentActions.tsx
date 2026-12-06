import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck, ListChecks, Package, Pencil, Plus, UserCheck, X, ClipboardList } from 'lucide-react';
import { Button, Input, Select, Textarea } from '@/components/ui';
import { MATRIX_STATUSES, PRIORITIES, type MatrixIncident, type MatrixResource, type MatrixStatus, type Priority, type ResourceState } from '@/data/matrixTypes';
import { SEVERITY_META } from '@/lib/alerts';
import { canUnassign, checkMove, diffResources, editableResources, RESOURCE_STATE_LABEL, STATUS_LABEL } from '@/lib/matrixCore';
import { RESOURCE_OPTIONS } from './meta';

export type ActionKind = 'team' | 'resources' | 'priority' | 'note' | 'status' | 'resolve';

const ACTIONS: { kind: ActionKind; label: string; icon: typeof Pencil }[] = [
  { kind: 'team', label: 'Assign team', icon: UserCheck },
  { kind: 'resources', label: 'Assign resources', icon: Package },
  { kind: 'priority', label: 'Change priority', icon: ListChecks },
  { kind: 'note', label: 'Add note', icon: Pencil },
  { kind: 'status', label: 'Update status', icon: ClipboardList },
];

export function ActionBar({ incident, open, onOpen }: { incident: MatrixIncident; open: ActionKind | null; onOpen: (a: ActionKind | null) => void }) {
  const resolved = incident.status === 'resolved';
  return (
    <div className="mx-actions" role="group" aria-label="Incident actions">
      {ACTIONS.map(({ kind, label, icon: Icon }) => (
        <Button key={kind} size="md" variant="secondary" leadingIcon={<Icon size={18} aria-hidden="true" />} aria-expanded={open === kind}
          onClick={() => onOpen(open === kind ? null : kind)}>
          {kind === 'team' && incident.team ? 'Change team' : label}
        </Button>
      ))}
      <Button size="md" variant="primary" leadingIcon={<CircleCheck size={18} aria-hidden="true" />} aria-expanded={open === 'resolve'} disabled={resolved}
        onClick={() => onOpen(open === 'resolve' ? null : 'resolve')}>
        {resolved ? 'Resolved' : 'Resolve'}
      </Button>
    </div>
  );
}

function FormShell({ title, onSubmit, children }: { title: string; onSubmit: () => void; children: ReactNode }) {
  return (
    <form className="mx-form" aria-label={title} onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(); }}>
      <h4 className="mx-form__title">{title}</h4>
      {children}
    </form>
  );
}

/* ---------- Assign team ---------- */
export function TeamForm({ incident, teams, load, pendingTo, onSubmit, onUnassign, onCancel }: {
  incident: MatrixIncident; teams: string[]; load: Record<string, string[]>; pendingTo?: MatrixStatus;
  onSubmit: (team: string) => void; onUnassign: () => void; onCancel: () => void;
}) {
  const [team, setTeam] = useState(incident.team ?? '');
  const options = teams.map((t) => {
    const others = (load[t] ?? []).filter((id) => id !== incident.id);
    return { value: t, label: others.length ? `${t} — also on ${others.join(', ')}` : t };
  });
  const disabled = !team || (team === incident.team && !pendingTo);
  return (
    <FormShell title={incident.team ? 'Change assigned team' : 'Assign a team'} onSubmit={() => { if (!disabled) onSubmit(team); }}>
      {pendingTo && <p className="mx-form__note">Choose a team to continue: this incident will then move to <strong>{STATUS_LABEL[pendingTo]}</strong>.</p>}
      {!pendingTo && !incident.team && incident.status === 'prioritized' && <p className="mx-form__note">Assigning a team moves this incident to <strong>TEAM ASSIGNED</strong>.</p>}
      <Select label="Team" placeholder="Choose a team…" options={options} value={team} onChange={(e) => setTeam(e.target.value)} autoFocus />
      <div className="mx-form__buttons">
        <Button type="submit" variant="primary" disabled={disabled}>{incident.team ? 'Reassign team' : 'Assign team'}</Button>
        {incident.team && canUnassign(incident.status) && <Button onClick={onUnassign}>Unassign {incident.team}</Button>}
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
      {incident.team && !canUnassign(incident.status) && <p className="mx-form__hint">A team stays assigned while the incident is {STATUS_LABEL[incident.status]}. You can switch to a different team.</p>}
    </FormShell>
  );
}

/* ---------- Assign resources ---------- */
let resSeq = 0;
export function ResourcesForm({ incident, onSave, onCancel }: { incident: MatrixIncident; onSave: (list: MatrixResource[]) => void; onCancel: () => void }) {
  const fromInventory = incident.resources.filter((r) => r.allocationId);
  const original = editableResources(incident.resources);
  const [draft, setDraft] = useState<MatrixResource[]>(original);
  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [state, setState] = useState<ResourceState>('requested');
  const qtyRef = useRef<HTMLInputElement>(null);
  const diff = diffResources(original, draft);
  const qtyNum = Math.floor(Number(qty));
  const qtyValid = Number.isFinite(qtyNum) && qtyNum >= 1 && qtyNum <= 99999;

  const add = () => {
    if (!name || !qtyValid) { qtyRef.current?.focus(); return; }
    setDraft((d) => [...d, { id: `new-${++resSeq}-${Date.now().toString(36)}`, name, quantity: qtyNum, state }]);
    setName(''); setQty('1');
  };
  const patch = (id: string, p: Partial<MatrixResource>) => setDraft((d) => d.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const stateOptions = (Object.keys(RESOURCE_STATE_LABEL) as ResourceState[]).map((s) => ({ value: s, label: RESOURCE_STATE_LABEL[s] }));
  const nameOptions = RESOURCE_OPTIONS.map((n) => ({ value: n, label: n }));

  return (
    <FormShell title="Assign resources" onSubmit={() => { if (diff.changed) onSave(draft); }}>
      {draft.length === 0 ? <p className="mx-form__hint">No resources on this incident yet.</p> : (
        <ul className="mx-res-edit">
          {draft.map((r) => (
            <li key={r.id} className="mx-res-edit__row">
              <span className="mx-res-edit__name">{r.name}</span>
              <input type="number" className="control mx-res-edit__qty" min={1} max={99999} value={r.quantity} aria-label={`Quantity of ${r.name}`}
                onChange={(e) => { const n = Math.floor(Number(e.target.value)); if (Number.isFinite(n) && n >= 1) patch(r.id, { quantity: Math.min(n, 99999) }); }} />
              <select className="control mx-res-edit__state" value={r.state} aria-label={`Status of ${r.name}`} onChange={(e) => patch(r.id, { state: e.target.value as ResourceState })}>
                {stateOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <button type="button" className="icon-btn" aria-label={`Remove ${r.name}`} onClick={() => setDraft((d) => d.filter((x) => x.id !== r.id))}><X size={18} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
      {fromInventory.length > 0 && (
        <p className="mx-form__hint">
          Also assigned from inventory: {fromInventory.map((r) => `${r.name}${r.quantity > 1 ? ` × ${r.quantity.toLocaleString()}` : ''}`).join(', ')}. Release these on the <Link to="/resources">Resources</Link> page.
        </p>
      )}
      <fieldset className="mx-res-add">
        <legend>Add a resource</legend>
        <Select label="Resource" placeholder="Choose a resource…" options={nameOptions} value={name} onChange={(e) => setName(e.target.value)} />
        <Input ref={qtyRef} label="Quantity" type="number" min={1} max={99999} value={qty} onChange={(e) => setQty(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} error={qty !== '' && !qtyValid ? 'Enter a whole number from 1 to 99,999' : undefined} />
        <Select label="Status" options={stateOptions} value={state} onChange={(e) => setState(e.target.value as ResourceState)} />
        <Button leadingIcon={<Plus size={18} aria-hidden="true" />} onClick={add} disabled={!name || !qtyValid}>Add</Button>
      </fieldset>
      <div className="mx-form__buttons">
        <Button type="submit" variant="primary" disabled={!diff.changed}>Save resources</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </FormShell>
  );
}

/* ---------- Change priority ---------- */
export function PriorityForm({ incident, onSubmit, onCancel }: { incident: MatrixIncident; onSubmit: (p: Priority) => void; onCancel: () => void }) {
  const [p, setP] = useState<Priority>(incident.priority);
  return (
    <FormShell title="Change priority" onSubmit={() => { if (p !== incident.priority) onSubmit(p); }}>
      <Select label="Priority" value={p} onChange={(e) => setP(e.target.value as Priority)} autoFocus
        options={PRIORITIES.map((x) => ({ value: x, label: `${SEVERITY_META[x].label}${x === incident.priority ? ' (current)' : ''}` }))} />
      <p className="mx-form__hint">The Dashboard shows this priority as the incident's severity.</p>
      <div className="mx-form__buttons">
        <Button type="submit" variant="primary" disabled={p === incident.priority}>Change priority</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </FormShell>
  );
}

/* ---------- Add note ---------- */
export function NoteForm({ onSubmit, onCancel }: { onSubmit: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState('');
  const ok = text.trim().length > 0;
  return (
    <FormShell title="Add a note" onSubmit={() => { if (ok) onSubmit(text.trim()); }}>
      <Textarea label="Note" rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} hint={`${text.length}/500 · Visible to everyone working on this incident`} autoFocus />
      <div className="mx-form__buttons">
        <Button type="submit" variant="primary" disabled={!ok}>Add note</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </FormShell>
  );
}

/* ---------- Update status ---------- */
export function StatusForm({ incident, onSubmit, onNeedTeam, onCancel }: {
  incident: MatrixIncident; onSubmit: (to: MatrixStatus) => void; onNeedTeam: (to: MatrixStatus) => void; onCancel: () => void;
}) {
  const options = MATRIX_STATUSES.filter((s) => s !== incident.status);
  const [to, setTo] = useState<MatrixStatus>(options[Math.min(MATRIX_STATUSES.indexOf(incident.status), options.length - 1)] ?? options[0]);
  const check = checkMove(incident, to);
  return (
    <FormShell title="Update status" onSubmit={() => { if (check.ok) onSubmit(to); else onNeedTeam(to); }}>
      <Select label="Move to" value={to} onChange={(e) => setTo(e.target.value as MatrixStatus)} autoFocus
        options={options.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} hint={`Currently ${STATUS_LABEL[incident.status]}`} />
      {!check.ok && <p className="mx-form__note" role="status">{STATUS_LABEL[to]} needs an assigned team. You will choose one next, then the incident moves.</p>}
      <div className="mx-form__buttons">
        <Button type="submit" variant="primary">{check.ok ? `Move to ${STATUS_LABEL[to]}` : 'Choose a team…'}</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </FormShell>
  );
}

/* ---------- Resolve ---------- */
export function ResolveForm({ incident, onSubmit, onCancel }: { incident: MatrixIncident; onSubmit: (note: string) => void; onCancel: () => void }) {
  const [note, setNote] = useState('');
  return (
    <FormShell title={`Resolve ${incident.id}`} onSubmit={() => onSubmit(note.trim())}>
      <p className="mx-form__note">This closes the incident and moves it to <strong>RESOLVED</strong>. You can reopen it later with Update status.</p>
      <Textarea label="Resolution note (optional)" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
      <div className="mx-form__buttons">
        <Button type="submit" variant="primary" leadingIcon={<CircleCheck size={18} aria-hidden="true" />}>Resolve incident</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </FormShell>
  );
}


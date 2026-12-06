import { useMemo, useState } from 'react';
import { Button, Modal, Select } from '@/components/ui';
import type { MatrixIncident } from '@/data/matrixTypes';
import { activeIncidents, type TeamRow } from '@/lib/coordinator';

const PRIORITY_WORD: Record<MatrixIncident['priority'], string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };

interface Props {
  open: boolean;
  onClose: () => void;
  incidents: MatrixIncident[];
  /** Teams with their availability (from the map data + Response Matrix). */
  board: TeamRow[];
  /** Every team name that can be assigned on the Response Matrix. */
  teamNames: string[];
  /** Opened from an incident row / a team row: that side is chosen already. */
  incidentId?: string;
  team?: string;
  onAssign: (incident: MatrixIncident, team: string) => void;
}

/** Put a team on an incident. One dialog for all three entry points: the quick action, an incident row and a team row. */
export function DispatchDialog({ open, onClose, incidentId, team, ...rest }: Props) {
  const title = incidentId ? `Assign a team to ${incidentId}` : team ? `Deploy ${team}` : 'Assign a team to an incident';
  return (
    <Modal open={open} onClose={onClose} size="md" title={title}
      description="Simulated: nobody is notified. The Response Matrix, the Live Map and this dashboard update right away.">
      <DispatchForm onClose={onClose} presetIncident={incidentId} presetTeam={team} {...rest} />
    </Modal>
  );
}

function DispatchForm({ incidents, board, teamNames, presetIncident, presetTeam, onAssign, onClose }:
  Pick<Props, 'incidents' | 'board' | 'teamNames' | 'onAssign' | 'onClose'> & { presetIncident?: string; presetTeam?: string }) {
  const open = useMemo(() => activeIncidents(incidents), [incidents]);
  const [incidentId, setIncidentId] = useState(presetIncident ?? '');
  const [team, setTeam] = useState(presetTeam ?? '');
  const [error, setError] = useState<string>();

  const incident = open.find((i) => i.id === incidentId);
  const row = board.find((r) => r.team.name === team);

  const incidentOptions = open.map((i) => ({
    value: i.id,
    label: `${i.id} · ${i.type}, ${i.location} (${PRIORITY_WORD[i.priority]})${i.team ? ` · ${i.team}` : ' · no team yet'}`,
  }));
  const names = useMemo(() => {
    const free = new Set(board.filter((r) => r.availability === 'available').map((r) => r.team.name));
    const out = [...new Set([...board.map((r) => r.team.name), ...teamNames])];
    return out.sort((a, b) => Number(!free.has(a)) - Number(!free.has(b)) || a.localeCompare(b, undefined, { numeric: true }));
  }, [board, teamNames]);
  const teamOptions = names.map((n) => {
    const r = board.find((x) => x.team.name === n);
    return { value: n, label: r ? `${n} · ${r.availability === 'available' ? 'available' : 'deployed'}` : n };
  });

  const submit = () => {
    if (!incident) { setError('Choose an incident.'); return; }
    if (!team) { setError('Choose a team.'); return; }
    if (incident.team === team) { setError(`${team} is already assigned to ${incident.id}.`); return; }
    onAssign(incident, team);
    onClose();
  };

  const busy = row?.availability === 'deployed' && !!incident && !row.incidentIds.includes(incident.id);
  return (
    <form className="cdlg" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      <Select label="Incident" required value={incidentId} onChange={(e) => { setIncidentId(e.target.value); setError(undefined); }}
        placeholder={incidentOptions.length ? 'Choose an open incident' : 'No open incidents'} options={incidentOptions} disabled={incidentOptions.length === 0 || !!presetIncident}
        hint={incident ? (incident.team ? `Now assigned to ${incident.team}. Choosing another team reassigns it.` : 'No team assigned yet.') : undefined} />
      <Select label="Team" required value={team} onChange={(e) => { setTeam(e.target.value); setError(undefined); }}
        placeholder="Choose a team" options={teamOptions} disabled={!!presetTeam}
        hint={busy ? `${team} is deployed (${row!.where.toLowerCase()}). It will be assigned here as well.` : row ? `${row.team.members} members · ${row.where}` : undefined} />
      {error && <p className="field__error" role="alert">{error}</p>}
      <div className="cdlg__foot">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={incidentOptions.length === 0}>Assign team</Button>
      </div>
    </form>
  );
}

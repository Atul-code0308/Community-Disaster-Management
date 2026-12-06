import {incidentDemoMode} from '@/lib/incidentBackend';
import {BackendCommunity} from '@/layout/BackendWorkspaceHeader';
import { useState } from 'react';
import { Button, Card, EmergencyBanner, Modal, Segmented, Select } from '@/components/ui';
import { NOTIFY_OPTIONS, setNotifyPref, useNotifyPrefs } from '@/hooks/useNotifyPrefs';
import { useTheme, type ThemeChoice } from '@/hooks/useTheme';
import { useCommunity } from '@/layout/CommunityContext';
import { useEmergencyMode } from '@/layout/EmergencyModeContext';
import { PageContainer } from '@/layout/PageContainer';
import { usePerson } from '@/hooks/usePerson';

const THEMES: { value: ThemeChoice; label: string }[] = [{ value: 'system', label: 'Match my device' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }];

/** Preferences for this browser. Nothing here is sent anywhere. */
export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { active, enable, requestExit } = useEmergencyMode();
  const { community, communities, setCommunityId } = useCommunity();
  const prefs = useNotifyPrefs();
  const person = usePerson();
  const [resetting, setResetting] = useState(false);

  return (
      <PageContainer title="Settings" description="Profile, appearance, notifications and demo data.">
      <div className="settings">
        <EmergencyBanner status="info" title="Demo preferences">
          Theme changes apply to this browser. Community selection and notification filters below control demonstration content only. Database notifications in the notification center are mandatory in-app updates; external delivery is separate.
        </EmergencyBanner>

        <div className="settings__grid">
          <Card title="Profile" description="Signed-in account">
            <dl className="settings__facts">
              <div><dt>Name</dt><dd>{person.name}</dd></div>
              <div><dt>Role</dt><dd>{person.roleLabel}</dd></div>
              <div><dt>{incidentDemoMode?'Demonstration community':'Approved workspace'}</dt><dd>{incidentDemoMode?`${community.name} · ${community.region}`:<BackendCommunity/>}</dd></div>
            </dl>
            <p className="form-note">Profile information comes from your authenticated account. Contact your coordinator to change your access role.</p>
          </Card>

          <Card title="Community" description="Community used by demonstration pages; database pages use your approved membership">
            <Select label="Community" value={community.id} onChange={(e) => setCommunityId(e.target.value)}
              options={communities.map((c) => ({ value: c.id, label: `${c.name} (${c.region})` }))} hint="Applies only to demonstration pages, not your approved database scope." />
          </Card>

          <Card title="Appearance" description="Applies immediately and is remembered">
            <Segmented label="Theme" value={theme} options={THEMES} onChange={setTheme} />
          </Card>

          <Card title="Emergency mode" description="Shows critical information first, in larger type with higher contrast">
            <p className="settings__status" role="status">Emergency mode is <strong>{active ? 'ON' : 'OFF'}</strong>.</p>
            <p className="form-note">It only changes how information is shown. It does not send alerts or contact anyone.</p>
            <div className="settings__actions">
              {active ? <Button onClick={requestExit}>Exit emergency mode…</Button> : <Button variant="primary" onClick={enable}>Switch on emergency mode</Button>}
            </div>
          </Card>

          <Card title="Notifications" description="Demonstration bell menu preferences; database notifications remain enabled">
            <fieldset className="settings__checks">
              <legend className="sr-only">Show these in the notification menu</legend>
              {NOTIFY_OPTIONS.map((o) => (
                <label key={o.key} className="check settings__check">
                  <input type="checkbox" checked={prefs[o.key]} onChange={(e) => setNotifyPref(o.key, e.target.checked)} />
                  <span><strong>{o.label}</strong><span className="settings__hint">{o.hint}</span></span>
                </label>
              ))}
            </fieldset>
          </Card>

          <Card title="Demo data" description="Start the demonstration again">
            <p>Changes made on demonstration pages live only in this browser tab. Resetting reloads demonstration data. Saved database reports, assignments, messages and other records are not deleted. Your theme, emergency mode and notification choices are kept.</p>
            <div className="settings__actions"><Button onClick={() => setResetting(true)}>Reset demo data…</Button></div>
          </Card>
        </div>
      </div>

      <Modal open={resetting} onClose={() => setResetting(false)} size="sm" title="Reset demo data?" description="This cannot be undone."
        footer={<><Button variant="ghost" onClick={() => setResetting(false)}>Cancel</Button><Button variant="danger" onClick={() => window.location.reload()}>Reset demo data</Button></>}>
        <p>All changes made in this session will be cleared: new alerts, reported incidents, help requests, resource assignments, shelter check-ins, volunteer assignments and messages.</p>
      </Modal>
    </PageContainer>
  );
}

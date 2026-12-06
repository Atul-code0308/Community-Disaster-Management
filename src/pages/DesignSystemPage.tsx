import { useState } from 'react';
import { BellRing, Plus, Send, Users } from 'lucide-react';
import { Badge, Button, Card, Dropdown, DropdownItem, EmergencyBanner, EmptyState, Input, LoadingState, Modal, Select, StatCard, StatusBadge, Tabs, Textarea } from '@/components/ui';
import { STATUS_META, STATUS_ORDER } from '@/lib/status';
import { PageContainer } from '@/layout/PageContainer';

/** Living style guide at /design-system. Add each new shared component here. */
export default function DesignSystemPage() {
  const [open, setOpen] = useState(false);
  const [banner, setBanner] = useState(true);

  return (
    <PageContainer title="Design System" description="Reusable components and semantic status language. Every status pairs a color with an icon and a text label. All sample content on this page is fictional demo data.">
      <div className="stack">
        {banner && <EmergencyBanner status="critical" title="Flash flood — evacuate low-lying areas" action={<Button size="sm" variant="secondary">View details</Button>} onDismiss={() => setBanner(false)}>Sample banner. Uses role="alert" for critical and high levels.</EmergencyBanner>}

        <Card title="Status language" description="Use StatusBadge everywhere a severity or state is shown.">
          <div className="status-grid">
            {STATUS_ORDER.map((s) => (
              <div key={s} className="status-grid__item"><StatusBadge status={s} /><p>{STATUS_META[s].description}</p></div>
            ))}
          </div>
          <div className="row row--wrap" style={{ marginTop: 16 }}>
            <StatusBadge status="critical" size="sm" label="Evacuate now" />
            <Badge>Neutral</Badge><Badge tone="info">Tag</Badge>
          </div>
        </Card>

        <Card title="Buttons">
          <div className="row row--wrap">
            <Button variant="primary" leadingIcon={<Plus size={18} />}>Primary</Button>
            <Button>Secondary</Button><Button variant="ghost">Ghost</Button>
            <Button variant="danger" leadingIcon={<BellRing size={18} />}>Send alert</Button>
            <Button disabled>Disabled</Button><Button size="sm">Small</Button><Button size="lg">Large</Button>
          </div>
        </Card>

        <div className="grid-4">
          <StatCard label="Active alerts" value="—" status="critical" icon={<BellRing size={20} />} trend={{ direction: 'flat', text: 'Placeholder' }} />
          <StatCard label="Volunteers on duty" value="—" status="safe" icon={<Users size={20} />} />
          <StatCard label="Open requests" value="—" status="high" />
          <StatCard label="Shelters open" value="—" status="info" />
          {/* Dashboard variant: emphasis edge + status pill + one line of context (optionally a link via `to`). */}
          <StatCard label="Critical incidents" value={6} status="critical" emphasis="critical" icon={<BellRing size={20} />}
            badge={<StatusBadge size="sm" status="critical" label="Immediate action" />} context="2 still waiting for a team" />
        </div>

        <Card title="Form controls">
          <div className="form-grid">
            <Input label="Location" placeholder="Street or landmark" hint="Be as specific as you can." required />
            <Select label="Severity" placeholder="Choose severity" options={STATUS_ORDER.slice(0, 4).map((s) => ({ value: s, label: STATUS_META[s].label }))} />
            <Input label="Contact phone" defaultValue="abc" error="Enter a valid phone number." />
            <Textarea label="Details" placeholder="What is happening?" />
          </div>
        </Card>

        <Card title="Tabs, dropdown, modal, states">
          <Tabs label="Component demos" tabs={[
            { id: 'a', label: 'Actions', content: (
              <div className="row row--wrap">
                <Dropdown label="More actions" triggerClassName="btn btn--secondary btn--md" trigger="Actions">
                  <DropdownItem icon={<Send size={18} />}>Broadcast</DropdownItem>
                  <DropdownItem>Duplicate</DropdownItem>
                  <DropdownItem danger>Archive</DropdownItem>
                </Dropdown>
                <Button variant="primary" onClick={() => setOpen(true)}>Open modal</Button>
              </div>) },
            { id: 'b', label: 'Loading', count: 1, content: <LoadingState label="Loading incidents…" /> },
            { id: 'c', label: 'Empty', content: <EmptyState icon={<BellRing size={24} />} title="No active alerts" description="Everything is quiet for now." action={<Button size="sm">Create alert</Button>} /> },
          ]} />
        </Card>

        <Card title="Banners">
          <div className="stack stack--sm">
            <EmergencyBanner status="high" title="Road closures on Route 9" />
            <EmergencyBanner status="warning" title="Heavy rain expected tonight" />
            <EmergencyBanner status="info" title="Community briefing at 18:00" />
            <EmergencyBanner status="safe" title="Boil-water notice lifted" />
          </div>
        </Card>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Send community alert" description="This message goes to everyone in the selected community."
        footer={<><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="danger" onClick={() => setOpen(false)}>Send alert</Button></>}>
        <div className="stack stack--sm"><Input label="Headline" /><Textarea label="Message" /></div>
      </Modal>
    </PageContainer>
  );
}

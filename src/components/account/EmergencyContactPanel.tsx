import { HeartPulse } from 'lucide-react';
import { Link } from 'react-router-dom';

export function EmergencyContactPanel({ residentMode=false }: { residentMode?: boolean }) {
  return <aside className="account-emergency" aria-label="Emergency contact details"><HeartPulse size={19}/><div><strong>Emergency contact</strong><p>{residentMode?'This public demo does not collect or send resident emergency contact details to responders.':'Manage the private contact details responders may need for your account.'}</p></div>{!residentMode&&<Link to="/account#emergency-contact">Manage</Link>}</aside>;
}

import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Eye, EyeOff, LifeBuoy, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/layout/AuthContext';
import { AuthError, sendPasswordReset, supabaseConfig } from '@/lib/supabaseAuth';
import { DASHBOARD_PATH } from '@/lib/roles';

export default function LoginPage() {
  const auth = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [callbackType, setCallbackType] = useState('');
  const hashType = location.pathname === '/auth/callback' ? (new URLSearchParams(location.hash.slice(1)).get('type') ?? '') : '';
  const isRecovery = callbackType === 'recovery' || hashType === 'recovery';

  useEffect(() => {
    if (location.pathname !== '/auth/callback') return;
    if (!location.hash) {
      const searchDescription = new URLSearchParams(location.search).get('error_description');
      if (searchDescription) {
        window.history.replaceState({}, document.title, '/auth/callback');
        setError(searchDescription.replaceAll('+', ' '));
      }
      return;
    }
    const params = new URLSearchParams(location.hash.slice(1));
    const access = params.get('access_token');
    const refresh = params.get('refresh_token');
    const type = params.get('type') ?? '';
    const description = params.get('error_description');
    window.history.replaceState({}, document.title, '/auth/callback');
    if (description) { setError(description.replaceAll('+', ' ')); return; }
    if (!access || !refresh) return;
    setCallbackType(type);
    setBusy(true);
    void auth.acceptCallback(access, refresh, Number(params.get('expires_in') ?? 3600))
      .then(() => { if (type !== 'recovery') setNotice('Your email link has been confirmed. Your account will be available after coordinator approval.'); })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'This link could not be verified. Request a fresh link.'))
      .finally(() => setBusy(false));
  }, [location.pathname, location.hash, location.search, auth.acceptCallback]);

  useEffect(() => {
    if (auth.status === 'authenticated' && auth.role && !isRecovery) {
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== '/login' && from !== '/auth/callback' ? from : auth.role && auth.role in DASHBOARD_PATH ? DASHBOARD_PATH[auth.role as keyof typeof DASHBOARD_PATH] : '/access-denied', { replace: true });
    }
  }, [auth.status, auth.role, isRecovery, location.pathname, location.state, navigate]);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      if (callbackType === 'recovery') {
        if (newPassword.length < 8) throw new Error('Use at least 8 characters for your new password.');
        await auth.setNewPassword(newPassword); setCallbackType(''); setNewPassword(''); setNotice('Password updated. Sign in with your new password.');
      } else {
        await auth.signIn(email, password);
        if (auth.status === 'unverified') setNotice('Verify your email using the link we sent before signing in.');
        else if (auth.status === 'pending') setNotice('Your account is pending coordinator approval.');
        else if (auth.status === 'suspended') setNotice('This account is suspended. Contact your organization administrator.');
        else if (auth.status === 'unsupported_role') setNotice('Your account is verified, but this role does not have a dashboard in this application yet.');
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unable to sign in. Please try again.';
      setError(/invalid login credentials|invalid_credentials/i.test(message) ? 'Email or password is incorrect.' : message);
    } finally { setBusy(false); }
  }

  async function forgotPassword() {
    setError(''); setNotice('');
    if (!email.trim()) { setError('Enter your email address first, then choose Forgot password.'); return; }
    setBusy(true);
    try {
      await sendPasswordReset(email, `${window.location.origin}/auth/callback`);
      setNotice('If an account exists for that address, a password reset link is on its way. Check your inbox.');
    } catch (e) { setError(e instanceof AuthError ? e.message : 'We could not send a reset link. Try again.'); }
    finally { setBusy(false); }
  }

  const accountMessage = auth.status === 'pending' ? 'Your email is verified. Your account is pending coordinator approval.'
    : auth.status === 'suspended' ? 'This account is suspended. Contact your organization administrator for help.'
      : auth.status === 'more_information_required' ? 'A coordinator needs more information. Open your application status to read the review note.'
        : auth.status === 'application_rejected' ? 'Your application was rejected. Open the status page for the coordinator note and next steps.'
      : auth.status === 'unverified' ? 'Verify your email using the link we sent before signing in.'
      : auth.status === 'unsupported_role' ? 'Your account is approved, but this role does not have a dashboard in this application yet.'
        : auth.status === 'account_check_failed' ? 'We could not check your account approval. Sign-in remains blocked until the account status can be verified.' : '';

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <header className="auth-brand">
          <div className="auth-brand__mark"><AlertTriangle size={25} aria-hidden="true" /></div>
          <div><p className="auth-brand__name">Community Alert Matrix</p><p className="auth-brand__caption">Emergency coordination portal</p></div>
        </header>

        <div className="auth-intro">
          <span className="auth-intro__icon"><LockKeyhole size={19} aria-hidden="true" /></span>
          <h1 id="auth-title">{isRecovery ? 'Set a new password' : 'Sign in to your account'}</h1>
          <p>{isRecovery ? 'Choose a new password to secure your account.' : 'Authorized emergency personnel only. Sign in to continue.'}</p>
        </div>

        {!supabaseConfig.configured && <div className="auth-message auth-message--warning" role="status"><strong>Authentication is not configured.</strong><span>Add the Supabase project URL and publishable anon key to the local environment before sign-in can work.</span></div>}
        {accountMessage && <div className="auth-message auth-message--info" role="status"><ShieldCheck size={18} aria-hidden="true" /><span>{accountMessage}</span></div>}
        {auth.message && <div className="auth-message auth-message--info" role="status">{auth.message}</div>}
        {notice && <div className="auth-message auth-message--success" role="status">{notice}</div>}
        {error && <div className="auth-message auth-message--error" role="alert">{error}</div>}

        <form className="auth-form" onSubmit={(e) => void submit(e)}>
          {!isRecovery && <>
            <label className="auth-label" htmlFor="login-email">Email address</label>
            <input className="auth-input" id="login-email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <div className="auth-password-label"><label className="auth-label" htmlFor="login-password">Password</label><button type="button" className="auth-link" onClick={() => void forgotPassword()} disabled={busy}>Forgot password?</button></div>
            <div className="auth-password"><input className="auth-input" id="login-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="auth-eye" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((v) => !v)}>{showPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button></div>
          </>}
          {isRecovery && <><label className="auth-label" htmlFor="new-password">New password</label><input className="auth-input" id="new-password" type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></>}
          <button className="auth-submit" type="submit" disabled={busy || auth.status === 'loading' || !supabaseConfig.configured}>
            {busy ? 'Please wait…' : isRecovery ? 'Update password' : 'Sign in'}
          </button>
        </form>

        <p className="auth-verification"><ShieldCheck size={16} aria-hidden="true" /> New accounts must verify their email and receive coordinator approval before operational access.</p>
        {callbackType === 'signup' && notice && <p className="auth-verification">Email confirmation complete. You can sign in once your account has been approved.</p>}
        {auth.session && auth.status !== 'authenticated' && <p className="auth-registration-links"><Link to="/application-status">View application status</Link></p>}
        <p className="auth-registration-links">Need an operational account? <Link to="/register">Apply for an account</Link></p>
        <Link className="auth-emergency" to="/request-help"><LifeBuoy size={19} aria-hidden="true" /><span><strong>Request Emergency Help</strong><small>Continue without login</small></span><span aria-hidden="true">→</span></Link>
        <p className="auth-footer">If you are in immediate danger, call your local emergency number first.</p>
      </section>
      <p className="auth-bottom">Community Alert Matrix <span aria-hidden="true">·</span> Secure access for response teams</p>
    </main>
  );
}

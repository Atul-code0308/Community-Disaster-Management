import { createClient } from 'npm:@supabase/supabase-js@2';

const allowedRoles = new Set(['coordinator_team','rescue_team','volunteer','shelter_manager','resource_provider','team_member']);
const docTypes = new Set(['application/pdf','image/jpeg','image/png']);
const encoder = new TextEncoder();
const json = (data: unknown, status = 200, origin = '') => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': origin,
    'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
    'access-control-allow-methods': 'POST, OPTIONS', 'vary': 'Origin' },
});
const safe = (value: FormDataEntryValue | null, max = 500) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]!);

Deno.serve(async (request) => {
  const site = Deno.env.get('APP_SITE_URL')?.replace(/\/$/, '');
  const origin = request.headers.get('origin') ?? '';
  if (!site || origin !== new URL(site).origin) return json({ error: 'Registration service is not configured for this site.' }, 403, origin);
  if (request.method === 'OPTIONS') return new Response('ok', { headers: {
    'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
    'access-control-allow-methods': 'POST, OPTIONS', 'vary': 'Origin',
  } });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405, origin);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const adminKey = Deno.env.get('APP_SUPABASE_ADMIN_KEY');
  const resendKey = Deno.env.get('RESEND_API_KEY');
  const fromEmail = Deno.env.get('AUTH_EMAIL_FROM');
  const salt = Deno.env.get('REGISTRATION_RATE_LIMIT_SALT');
  if (!supabaseUrl || !anonKey || !adminKey || !resendKey || !fromEmail || !salt) {
    return json({ error: 'Registration requires administrator configuration.' }, 503, origin);
  }
  const admin = createClient(supabaseUrl, adminKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });

  try {
    const forwarded = request.headers.get('x-forwarded-for')?.split(',').map((part) => part.trim()).filter(Boolean) ?? [];
    const clientIp = request.headers.get('cf-connecting-ip') ?? forwarded.at(-1) ?? 'unknown';
    const fingerprint = await crypto.subtle.digest('SHA-256', encoder.encode(`${salt}:${clientIp}`));
    const fp = [...new Uint8Array(fingerprint)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const { data: withinLimit, error: rateError } = await admin.rpc('consume_registration_rate_limit', { p_fingerprint: fp });
    if (rateError) throw new Error('Registration rate control is unavailable.');
    if (!withinLimit) return json({ error: 'Too many registration attempts. Please wait and try again.' }, 429, origin);

    const form = await request.formData();
    const email = safe(form.get('email'), 254).toLowerCase();
    const password = safe(form.get('password'), 128);
    const role = safe(form.get('requested_role'), 40);
    const contactName = safe(form.get('contact_name'), 120);
    const phone = safe(form.get('phone'), 50);
    const organizationId = safe(form.get('organization_id'), 80);
    let communityId = safe(form.get('community_id'), 80);
    let details: Record<string, unknown>;
    try { details = JSON.parse(safe(form.get('details'), 12000) || '{}') as Record<string, unknown>; }
    catch { return json({ error: 'Application details were invalid. Review the form and try again.' }, 400, origin); }
    if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 10 || !contactName || !phone || !allowedRoles.has(role)) {
      return json({ error: 'Check the email, password, contact details and selected account type.' }, 400, origin);
    }
    if (role === 'coordinator_team' && !Array.isArray(details.responsibilities)) return json({ error: 'List the coordinator team responsibilities requested.' }, 400, origin);

    let shelterId: string | null = null;
    if (role === 'shelter_manager') {
      shelterId = safe(form.get('shelter_id'), 80);
      const { data: shelter } = await admin.from('shelters').select('id,organization_id,community_id,is_approved,manager_id')
        .eq('id', shelterId).eq('is_approved', true).is('manager_id', null).maybeSingle();
      if (!shelter) return json({ error: 'That shelter is no longer accepting manager applications.' }, 400, origin);
      // Scope is taken from the selected approved shelter, never trusted from the browser.
      communityId = shelter.community_id; form.set('organization_id', shelter.organization_id);
    }

    const orgId = role === 'shelter_manager' ? safe(form.get('organization_id'), 80) : organizationId;
    const { data: scope } = await admin.from('organizations').select('id,name,is_approved,application_open')
      .eq('id', orgId).eq('is_approved', true).eq('application_open', true).maybeSingle();
    if (!scope) return json({ error: 'Choose an approved organization currently accepting applications.' }, 400, origin);
    const { data: community } = await admin.from('communities').select('id,organization_id,application_open')
      .eq('id', communityId).eq('organization_id', orgId).eq('application_open', true).maybeSingle();
    if (!community) return json({ error: 'Choose an open community in that organization.' }, 400, origin);

    const teamId = role === 'team_member' ? safe(form.get('team_id'), 80) : '';
    if (role === 'team_member') {
      const { data: team } = await admin.from('teams').select('id').eq('id', teamId).eq('organization_id', orgId)
        .eq('community_id', communityId).eq('accepting_members', true).maybeSingle();
      if (!team) return json({ error: 'Choose a team that is accepting members.' }, 400, origin);
      details.team_id = teamId;
    }
    if (role === 'rescue_team' && (!safe(details.team_name as string,120) || !safe(details.operating_area as string,240)
      || !Array.isArray(details.capabilities) || !details.capabilities.length)) {
      return json({ error: 'Rescue team name and operating area are required.' }, 400, origin);
    }
    if (role === 'volunteer' && (!Array.isArray(details.skills) || !safe(details.service_area as string,240))) {
      return json({ error: 'Add volunteer skills and a service area.' }, 400, origin);
    }
    if (role === 'coordinator_team' && !safe(details.responsibilities_text as string,1000)) {
      return json({ error: 'Describe the coordinator team responsibilities requested.' }, 400, origin);
    }

    const files = form.getAll('documents').filter((entry): entry is File => entry instanceof File && entry.size > 0);
    if (role === 'rescue_team' && files.length === 0) return json({ error: 'Rescue team applications require verification documents.' }, 400, origin);
    if (files.length > 5 || files.some((file) => file.size > 10 * 1024 * 1024 || !docTypes.has(file.type))) {
      return json({ error: 'Upload up to five PDF, JPEG or PNG files of 10 MB or less each.' }, 400, origin);
    }
    for (const file of files) {
      const bytes = new Uint8Array(await file.slice(0,8).arrayBuffer());
      const valid = file.type==='application/pdf' ? bytes[0]===0x25&&bytes[1]===0x50&&bytes[2]===0x44&&bytes[3]===0x46
        : file.type==='image/jpeg' ? bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff
          : bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4e&&bytes[3]===0x47;
      if (!valid) return json({ error: 'A document file does not match its PDF/JPEG/PNG format.' }, 400, origin);
    }

    const callback = `${site}/auth/callback`;
    const { data: generated, error: createError } = await admin.auth.admin.generateLink({
      type: 'signup', email, password,
      options: { data: { display_name: contactName }, redirectTo: callback },
    });
    if (createError || !generated.user) {
      return json({ code: 'duplicate_or_invalid_email', error: 'This email may already have an account. Sign in or reset the password, or check the address and try again.' }, 409, origin);
    }
    const userId = generated.user.id;
    let appId: string | null = null;
    const uploaded: string[] = [];
    try {
      const { error: profileError } = await admin.from('profiles').upsert({ user_id: userId, display_name: contactName });
      if (profileError) throw profileError;
      const { data: app, error: appError } = await admin.from('verification_applications').insert({
        organization_id: orgId, community_id: communityId, applicant_id: userId, requested_role: role,
        organization_name: scope.name, contact_name: contactName, phone, status: 'submitted', application_details: details,
        shelter_id: shelterId,
      }).select('id').single();
      if (appError || !app) throw appError ?? new Error('Unable to save your application.');
      appId = app.id;
      for (const file of files) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'document';
        const path = `${app.id}/${crypto.randomUUID()}-${safeName}`;
        const { error: uploadError } = await admin.storage.from('verification-documents').upload(path, file, { contentType: file.type, upsert: false });
        if (uploadError) throw uploadError;
        uploaded.push(path);
        const { error: docError } = await admin.from('verification_documents').insert({ application_id: app.id, applicant_id: userId, storage_path: path, document_type: file.type });
        if (docError) throw docError;
      }
      const { error: historyError } = await admin.from('application_history').insert({ application_id: app.id, actor_id: userId, status: 'submitted', note: 'Application received.' });
      if (historyError) throw historyError;

      const actionLink = generated.properties?.action_link;
      if (!actionLink) throw new Error('Unable to create the email verification link.');
      const emailResponse = await fetch('https://api.resend.com/emails', {
        method: 'POST', headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: fromEmail, to: [email], subject: 'Verify your Community Alert Matrix account',
          html: `<p>Hello ${escapeHtml(contactName)},</p><p>Your ${escapeHtml(role.replaceAll('_',' '))} application was received and is marked <strong>Submitted</strong>.</p><p>Verify your email to sign in and track its status. Operational access begins only after approval.</p><p><a href="${escapeHtml(actionLink)}">Verify email address</a></p>`,
          text: `Hello ${contactName}, your ${role} application was received. Verify your email to sign in and track its status. Operational access begins only after approval. ${actionLink}` }),
      });
      if (!emailResponse.ok) throw new Error('Application saved, but verification email delivery failed. Ask an administrator to resend it.');
      return json({ application_id: app.id, status: 'submitted', message: 'Application submitted. Check your email to verify the account, then sign in to track review.' }, 201, origin);
    } catch (error) {
      if (uploaded.length) await admin.storage.from('verification-documents').remove(uploaded);
      if (appId) await admin.from('verification_applications').delete().eq('id', appId);
      await admin.auth.admin.deleteUser(userId);
      throw error;
    }
  } catch (error) {
    console.error('register-application failed', error);
    return json({ error: error instanceof Error ? error.message : 'We could not submit this application. Please try again.' }, 500, origin);
  }
});

import { createClient } from 'npm:@supabase/supabase-js@2';

const HELP_TYPES = new Set(['medical','rescue','evacuation','food','water','shelter','transportation','missing_person','other']);
const URGENCIES = new Set(['critical','high','medium','low']);
const PHOTO_TYPES = new Set(['image/jpeg','image/png','image/webp']);
const MAX_PHOTOS = 3;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const encoder = new TextEncoder();
type ResponseRow = { id: string; public_reference: string; public_status: string; created_at: string; tracking_token_hash: string };

const json = (data: unknown, status = 200, origin = '') => new Response(JSON.stringify(data), { status, headers: {
  'content-type':'application/json', 'access-control-allow-origin':origin,
  'access-control-allow-headers':'authorization, apikey, content-type, x-client-info',
  'access-control-allow-methods':'POST, OPTIONS', 'vary':'Origin', 'cache-control':'no-store',
} });
const str = (form: FormData, key: string, max: number) => {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim().slice(0,max) : '';
};
const sha256 = async (value: string) => {
  const digest = await crypto.subtle.digest('SHA-256',encoder.encode(value));
  return [...new Uint8Array(digest)].map((b)=>b.toString(16).padStart(2,'0')).join('');
};
const randomReference = () => {
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const bytes=crypto.getRandomValues(new Uint8Array(12));
  return `CAM-${[...bytes].map((b)=>chars[b%chars.length]).join('')}`;
};
const escapeHtml = (value:string) => value.replace(/[&<>"']/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]!);

function validImage(file: File, bytes: Uint8Array) {
  if (file.type==='image/jpeg') return bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
  if (file.type==='image/png') return bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4e&&bytes[3]===0x47;
  return file.type==='image/webp'&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
}

Deno.serve(async (request) => {
  const allowedOrigins = (Deno.env.get('APP_SITE_URL') ?? '')
    .split(',')
    .map((entry) => { try { return new URL(entry.trim()).origin; } catch { return ''; } })
    .filter(Boolean);
  const origin = request.headers.get('origin') ?? '';
  if (!allowedOrigins.length || !allowedOrigins.includes(origin)) return json({error:'Public help is not configured for this site.'},403,origin);
  if (request.method==='OPTIONS') return new Response('ok',{headers:{
    'access-control-allow-origin':origin,'access-control-allow-headers':'authorization, apikey, content-type, x-client-info',
    'access-control-allow-methods':'POST, OPTIONS','vary':'Origin',
  }});
  if (request.method!=='POST') return json({error:'Method not allowed.'},405,origin);

  const supabaseUrl=Deno.env.get('SUPABASE_URL');
  const adminKey=Deno.env.get('APP_SUPABASE_ADMIN_KEY');
  const limitSalt=Deno.env.get('HELP_REQUEST_RATE_LIMIT_SALT');
  const trackingPepper=Deno.env.get('HELP_REQUEST_TRACKING_PEPPER');
  const resendKey=Deno.env.get('RESEND_API_KEY');
  const fromEmail=Deno.env.get('AUTH_EMAIL_FROM');
  if(!supabaseUrl||!adminKey||!limitSalt||!trackingPepper){
    return json({error:'Public help requires administrator configuration.'},503,origin);
  }
  const admin=createClient(supabaseUrl,adminKey,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});

  try {
    const ip=request.headers.get('cf-connecting-ip')??request.headers.get('x-real-ip')??request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()??'unknown';
    const consume=async(action:'submit'|'track',limit:number)=>{
      const fp=await sha256(`${limitSalt}:${ip}`);
      const {data,error}=await admin.rpc('consume_public_help_rate_limit',{p_fingerprint:fp,p_action:action,p_limit:limit,p_window_seconds:3600});
      if(error) throw new Error('Public help abuse protection is unavailable.');
      return data===true;
    };
    if(request.headers.get('content-type')?.includes('application/json')){
      if(!await consume('track',20)) return json({error:'Too many tracking attempts. Please wait and try again later.'},429,origin);
      const body=await request.json().catch(()=>null) as {reference?:unknown;tracking_secret?:unknown}|null;
      const reference=typeof body?.reference==='string'?body.reference.trim().toUpperCase():'';
      const token=typeof body?.tracking_secret==='string'?body.tracking_secret.trim():'';
      if(!/^CAM-[A-HJ-NP-Z2-9]{12}$/.test(reference)||!/^[A-Za-z0-9_-]{43}$/.test(token)){
        return json({error:'We could not verify that reference and tracking secret. Check them and try again.'},404,origin);
      }
      const tokenHash=await sha256(`${trackingPepper}:${token}`);
      const {data,error}=await admin.rpc('track_public_help_request',{p_reference:reference,p_token_hash:tokenHash});
      if(error) throw new Error('Secure tracking is temporarily unavailable.');
      if(!data) return json({error:'We could not verify that reference and tracking secret. Check them and try again.'},404,origin);
      return json(data,200,origin);
    }
    if(!await consume('submit',10)) return json({error:'Too many requests from this connection. Call your local emergency number if someone is in immediate danger.'},429,origin);

    const form=await request.formData();
    const idempotencyKey=str(form,'idempotency_key',64);
    const token=str(form,'tracking_secret',64);
    const orgId=str(form,'organization_id',64);
    const communityId=str(form,'community_id',64);
    const name=str(form,'requester_name',120);
    const phone=str(form,'phone',40);
    const location=str(form,'precise_location',500);
    const requestType=str(form,'request_type',40);
    const description=str(form,'description',2000);
    const urgency=str(form,'urgency',20);
    const injury=str(form,'injury_information',1200);
    const special=str(form,'special_assistance',1200);
    const peopleRaw=str(form,'people_affected',12);
    const latitudeRaw=str(form,'latitude',40);
    const longitudeRaw=str(form,'longitude',40);
    const phoneDigits=phone.replace(/\D/g,'');
    const people=Number(peopleRaw);
    const latitude=latitudeRaw===''?null:Number(latitudeRaw);
    const longitude=longitudeRaw===''?null:Number(longitudeRaw);
    const idempotency=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey);
    const coordsValid=(latitude===null&&longitude===null)||(latitude!==null&&longitude!==null&&Number.isFinite(latitude)&&latitude>=-90&&latitude<=90&&Number.isFinite(longitude)&&longitude>=-180&&longitude<=180);
    if(!idempotency||!/^[A-Za-z0-9_-]{43}$/.test(token)||orgId.length<30||communityId.length<30
      ||name.length<2||phoneDigits.length<7||phoneDigits.length>15||!/^\+?[0-9\s().-]{7,25}$/.test(phone)
      ||location.length<3||!HELP_TYPES.has(requestType)||description.length<10||!URGENCIES.has(urgency)
      ||!Number.isInteger(people)||people<1||people>10000||injury.length>1200||special.length>1200||!coordsValid){
      return json({error:'Check the required name, phone, location, help type, description, people, urgency and location details.'},400,origin);
    }
    const tokenHash=await sha256(`${trackingPepper}:${token}`);
    const {data:existing,error:existingError}=await admin.from('help_requests')
      .select('id,public_reference,public_status,created_at,tracking_token_hash').eq('idempotency_key',idempotencyKey).maybeSingle() as {data:ResponseRow|null;error:unknown};
    if(existingError) throw new Error('Could not verify whether this request was already submitted.');
    if(existing){
      if(existing.tracking_token_hash!==tokenHash) return json({error:'This submission key was already used. Start a new request if you still need help.'},409,origin);
      return json({reference:existing.public_reference,status:existing.public_status,submitted_at:existing.created_at,message:'This request was already received. Use the same tracking secret to check its status.'},200,origin);
    }

    const {data:community,error:communityError}=await admin.from('communities').select('id,organization_id,name,public_help_open')
      .eq('id',communityId).eq('organization_id',orgId).eq('public_help_open',true).maybeSingle();
    if(communityError||!community) return json({error:'Choose a community currently accepting emergency requests.'},400,origin);
    const {data:organization,error:organizationError}=await admin.from('organizations').select('id,is_approved')
      .eq('id',orgId).eq('is_approved',true).maybeSingle();
    if(organizationError||!organization) return json({error:'This community is not available for public emergency requests.'},400,origin);

    const photos=form.getAll('photos').filter((item):item is File=>item instanceof File&&item.size>0);
    if(photos.length>MAX_PHOTOS||photos.some(file=>file.size>MAX_PHOTO_BYTES||!PHOTO_TYPES.has(file.type))){
      return json({error:'Attach up to three JPEG, PNG or WebP photos. Each photo must be 5 MB or less.'},400,origin);
    }
    for(const photo of photos){
      const bytes=new Uint8Array(await photo.slice(0,12).arrayBuffer());
      if(!validImage(photo,bytes)) return json({error:'A photo does not match its image format.'},400,origin);
    }

    const reference=randomReference();
    const {data:saved,error:saveError}=await admin.from('help_requests').insert({
      organization_id:orgId,community_id:communityId,requester_id:null,requester_name:name,phone,
      precise_location:location,location_latitude:latitude,location_longitude:longitude,
      request_type:requestType,urgency,description,people_affected:people,injury_information:injury,special_assistance:special,
      stage:'received',public_status:'submitted',public_reference:reference,tracking_token_hash:tokenHash,idempotency_key:idempotencyKey,
    }).select('id,public_reference,public_status,created_at').single();
    if(saveError||!saved){
      if((saveError as {code?:string}|null)?.code==='23505') return json({error:'This request may already have been submitted. Use your existing reference and tracking secret.'},409,origin);
      throw new Error('Unable to save this emergency request. Please try again.');
    }

    const uploaded:string[]=[];
    try{
      for(const photo of photos){
        const ext=photo.type==='image/jpeg'?'jpg':photo.type==='image/png'?'png':'webp';
        const path=`${saved.id}/${crypto.randomUUID()}.${ext}`;
        const {error:uploadError}=await admin.storage.from('help-request-photos').upload(path,photo,{contentType:photo.type,upsert:false});
        if(uploadError) throw new Error('A photo could not be stored securely.');
        uploaded.push(path);
        const {error:metaError}=await admin.from('help_request_documents').insert({help_request_id:saved.id,storage_path:path,content_type:photo.type,byte_size:photo.size});
        if(metaError) throw new Error('A photo could not be attached securely.');
      }
    }catch(error){
      if(uploaded.length) await admin.storage.from('help-request-photos').remove(uploaded);
      await admin.from('help_requests').delete().eq('id',saved.id);
      throw error;
    }

    await sendCoordinatorNotifications(admin,resendKey,fromEmail,origin,saved.id,reference,urgency);
    return json({reference:saved.public_reference,status:saved.public_status,submitted_at:saved.created_at,
      message:'Your request was submitted. Keep your reference and private tracking secret to check for updates.'},201,origin);
  }catch(error){
    console.error('public-help failed',error instanceof Error?error.message:'unknown failure');
    return json({error:'We could not submit or check this request right now. If someone is in immediate danger, call your local emergency number.'},503,origin);
  }
});

async function sendCoordinatorNotifications(admin:ReturnType<typeof createClient>,resendKey:string|undefined,fromEmail:string|undefined,site:string,requestId:string,reference:string,urgency:string){
  // The database notification rows are the durable notification queue. Email is optional and
  // must never be able to prevent an emergency request from being accepted.
  if(!resendKey||!fromEmail) return;
  const {data:alerts}=await admin.from('help_request_notifications').select('id,user_id').eq('help_request_id',requestId).eq('delivery_state','pending');
  for(const alert of alerts??[]){
    try{
      const {data:userData,error:userError}=await admin.auth.admin.getUserById(alert.user_id);
      if(userError||!userData.user?.email) throw new Error('coordinator contact unavailable');
      const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${resendKey}`,'Content-Type':'application/json'},
        body:JSON.stringify({from:fromEmail,to:[userData.user.email],subject:`New public emergency request · ${reference}`,
          text:`A public emergency request (${reference}) was submitted with ${urgency.toUpperCase()} urgency. Sign in to review it in the authorized operations workspace: ${site}/dashboard/coordinator`,
          html:`<p>A public emergency request <strong>${escapeHtml(reference)}</strong> was submitted with <strong>${escapeHtml(urgency.toUpperCase())}</strong> urgency.</p><p>Sign in to review the request in the authorized operations workspace.</p><p><a href="${escapeHtml(site)}/dashboard/coordinator">Open operations workspace</a></p><p>The email intentionally omits the requester’s phone and exact location.</p>`})});
      if(!response.ok) throw new Error('notification email delivery failed');
      await admin.from('help_request_notifications').update({delivery_state:'sent',delivered_at:new Date().toISOString(),delivery_error:null}).eq('id',alert.id);
    }catch{
      await admin.from('help_request_notifications').update({delivery_state:'failed',delivery_error:'Email delivery failed; in-app notification remains queued.'}).eq('id',alert.id);
    }
  }
}

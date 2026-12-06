import {useCallback,useEffect,useRef,useState} from 'react';
import {Button,Card,Input,Select} from '@/components/ui';
import {PageContainer} from '@/layout/PageContainer';
import {useAuth} from '@/layout/AuthContext';
import {useLogisticsQuery} from '@/components/logistics/useLogisticsQuery';
import {MAP_KINDS,MAP_LABELS,MAP_SYMBOLS,saveMapLocation,type DatabaseMapRecord,type LocationTarget,type MapKind,type MapResult} from '@/lib/mapBackend';
import {label} from '@/lib/incidentBackend';
import {validPoint,type GeoPoint,type MapBounds} from '@/lib/locationServices';
import {LeafletSurface} from './LeafletSurface';
import {LocationControls} from './LocationControls';
const EMPTY:DatabaseMapRecord[]=[];
export default function LiveDatabaseMap(){
 const {membership,session}=useAuth();const community=membership?.community_id;const [bounds,setBounds]=useState<MapBounds|null>(null);const [layers,setLayers]=useState<MapKind[]>([...MAP_KINDS]);const [status,setStatus]=useState('');const [severity,setSeverity]=useState('');const [category,setCategory]=useState('');const [revision,setRevision]=useState(0);const [panel,setPanel]=useState(true);const [selected,setSelected]=useState('');const [point,setPoint]=useState<GeoPoint|null>(null);const [focus,setFocus]=useState<GeoPoint|null>(null);const [lat,setLat]=useState('');const [lng,setLng]=useState('');const [manualError,setManualError]=useState('');const [nearbyKind,setNearbyKind]=useState('');const [radius,setRadius]=useState('10000');
 useEffect(()=>{const timer=setInterval(()=>setRevision(v=>v+1),60000);return()=>clearInterval(timer);},[]);
 const choose=useCallback((p:GeoPoint)=>{setPoint(p);setFocus(p);setLat(String(p.lat));setLng(String(p.lng));setManualError('');},[]);
 const pick=useCallback((p:GeoPoint)=>{setPoint(p);setLat(String(p.lat));setLng(String(p.lng));setManualError('');},[]);
 const query=useLogisticsQuery<MapResult>('map_viewport',{p_community:community,p_south:bounds?.south,p_west:bounds?.west,p_north:bounds?.north,p_east:bounds?.east,p_layers:layers,p_status:status,p_severity:severity,p_category:category},revision,!!community&&!!bounds);
 const nearby=useLogisticsQuery<MapResult>('map_nearby',{p_community:community,p_lat:point?.lat,p_lng:point?.lng,p_kind:nearbyKind,p_radius_m:Number(radius)},revision,!!community&&!!point&&!!nearbyKind);
 const cache=useRef<{key:string;data:MapResult}|null>(null);const identity=JSON.stringify([session?.user.id,session?.access_token,community,membership?.role,layers,status,severity,category]);
 if(query.error)cache.current=null;else if(query.data)cache.current={key:identity,data:query.data};
 const displayed=query.data??(query.loading&&cache.current?.key===identity?cache.current.data:undefined);
 const records=displayed?.records??EMPTY;const select=useCallback((r:DatabaseMapRecord)=>{setSelected(`${r.kind}:${r.id}`);setPanel(true);},[]);
 const record=[...records,...(nearby.data?.records??[])].find(r=>`${r.kind}:${r.id}`===selected);
 const refresh=()=>setRevision(v=>v+1);
 return <PageContainer width="wide" title="Live Map" description="Authorized database locations for your approved community.">
 <div className="stack"><p role="status">{query.error?'Backend unavailable':query.loading||!bounds?(displayed?'Refreshing database locations; previous records shown…':'Loading database locations…'):query.data?'Live database':'Database unavailable'}{displayed?.queried_at?` · Retrieved ${new Date(displayed.queried_at).toLocaleString()}`:''}</p>
 <div className="database-map-actions"><Button aria-expanded={panel} onClick={()=>setPanel(v=>!v)}>{panel?'Hide map panel':'Show map panel'}</Button><Button onClick={refresh}>Refresh map records</Button></div>
 <LocationControls point={point} onChoose={choose}/>
 <div className={`database-map-layout ${panel?'':'is-collapsed'}`}><div className="stack"><LeafletSurface records={records} point={point} focus={focus} onPick={pick} onBounds={setBounds} onSelect={select} autoFit/>
 <div className="database-map-legend" aria-label="Map legend">{MAP_KINDS.map(kind=><span key={kind}><b>{MAP_SYMBOLS[kind]}</b>{MAP_LABELS[kind]}</span>)}</div>
 <p>Precise incident/help locations are restricted to coordinators and assigned responders. Team positions are manually reported. Resource locations are shared only with permission. Road closures are unavailable: no reliable feed is configured.</p>
 {query.error&&<p role="alert">{query.error} Use Refresh map records to retry.</p>}{query.data?.total===0&&<Card title="No mapped records in this view"><p>No authorized records with saved coordinates match this viewport and filters. Zoom out, adjust filters or save a permitted location. Missing coordinates are never invented.</p></Card>}
 {query.data&&query.data.total>query.data.limit&&<p role="status">Showing {query.data.limit} of {query.data.total} matching locations. Zoom in or filter to see all relevant records.</p>}
 </div>{panel&&<aside className="database-map-side stack" aria-label="Map panel">
 <Card title="Layers and filters"><div className="stack"><div>{MAP_KINDS.map(kind=><label className="database-map-layer" key={kind}><input type="checkbox" checked={layers.includes(kind)} onChange={e=>setLayers(v=>e.target.checked?[...v,kind]:v.filter(k=>k!==kind))}/>{MAP_LABELS[kind]}</label>)}</div>
 <Select label="Map severity" value={severity} options={[{value:'',label:'All severities'},...['critical','high','medium','moderate','low','informational'].map(value=>({value,label:label(value)}))]} onChange={e=>setSeverity(e.target.value)}/>
 <Input label="Map status" hint="Exact status, such as open or in_progress" value={status} onChange={e=>setStatus(e.target.value)} maxLength={80}/><Input label="Map category" hint="Exact category, such as flood or water" value={category} onChange={e=>setCategory(e.target.value)} maxLength={80}/></div></Card>
 <Card title="Selected location"><div className="stack"><div className="database-map-fields"><Input label="Selected latitude" type="number" step="any" min={-90} max={90} value={lat} onChange={e=>{setLat(e.target.value);setPoint(null);setNearbyKind('');}}/><Input label="Selected longitude" type="number" step="any" min={-180} max={180} value={lng} onChange={e=>{setLng(e.target.value);setPoint(null);setNearbyKind('');}}/></div><Button onClick={()=>{const p={lat:Number(lat),lng:Number(lng)};if(lat===''||lng===''||!validPoint(p))setManualError('Enter valid latitude and longitude.');else choose(p);}}>Use entered coordinates</Button>{manualError&&<p role="alert">{manualError}</p>}<p>{point?`${point.lat.toFixed(6)}, ${point.lng.toFixed(6)} — not saved automatically.`:'Select a point on the map or use the location controls.'}</p>
 <Select label="Nearby radius" value={radius} options={[1000,5000,10000,25000,100000].map(value=>({value:String(value),label:`${value/1000} km`}))} onChange={e=>setRadius(e.target.value)}/><div className="database-map-actions"><Button disabled={!point} onClick={()=>setNearbyKind('shelter')}>Nearby shelters</Button><Button disabled={!point} onClick={()=>setNearbyKind('resource')}>Nearby resources</Button></div>
 {nearby.loading&&<p role="status">Searching nearby…</p>}{nearby.error&&<p role="alert">{nearby.error}</p>}{nearby.data&&<><p>{nearby.data.distance_method}. Straight-line distance, not a safe travel route.</p>{!nearby.data.records.length&&<p>No available authorized locations within this radius.</p>}<ul>{nearby.data.records.map(r=><li key={r.id}><Button onClick={()=>{setFocus({lat:r.latitude,lng:r.longitude});select(r);}}>{r.title} · {((r.distance_m??0)/1000).toFixed(2)} km</Button></li>)}</ul>{nearby.data.total>50&&<p>Nearest 50 of {nearby.data.total} shown. Reduce the radius to narrow the results.</p>}</>}
 </div></Card>
 {record&&<Card title={record.title}><div className="stack database-map-details"><p>{MAP_LABELS[record.kind]} · {label(record.status)} · {label(record.severity)}</p><p>{record.location}</p><p>{record.latitude.toFixed(6)}, {record.longitude.toFixed(6)}</p><p>Updated {new Date(record.updated_at).toLocaleString()}</p>{record.radius_m>0&&<p>Declared area radius: {record.radius_m} m</p>}<dl>{Object.entries(record.details).map(([key,value])=><div key={key}><dt>{label(key)}</dt><dd>{Array.isArray(value)?value.join(', '):String(value??'Not recorded')}</dd></div>)}</dl></div></Card>}
 <LocationEditor community={community??''} point={point} revision={revision} onSaved={refresh}/>
 </aside>}</div>
 <Card className="database-map-records" title={`Mapped records (${records.length})`} description="Accessible list of the same authorized viewport records."><ul>{records.map(r=><li key={`${r.kind}:${r.id}`}><Button onClick={()=>{select(r);setFocus({lat:r.latitude,lng:r.longitude});}}>{MAP_LABELS[r.kind]} · {r.title} · {label(r.status)}</Button></li>)}</ul></Card>
 </div></PageContainer>;
}
function LocationEditor({community,point,revision,onSaved}:{community:string;point:GeoPoint|null;revision:number;onSaved:()=>void}){
 const {session}=useAuth();const query=useLogisticsQuery<LocationTarget[]>('map_location_targets',{p_community:community},revision,!!community);const [targetId,setTargetId]=useState('');const [shared,setShared]=useState(false);const [radius,setRadius]=useState('0');const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [success,setSuccess]=useState('');const lock=useRef(false);const [target,setTarget]=useState<LocationTarget>();
 async function save(){if(!session||!point||!target||lock.current)return;lock.current=true;setBusy(true);setError('');setSuccess('');try{await saveMapLocation(session,target,point,shared,Number(radius));setSuccess('Location saved to the database.');setTarget(undefined);setTargetId('');onSaved();}catch(e){setError((e as Error).message+' Refresh targets before retrying an uncertain update.');}finally{lock.current=false;setBusy(false);}}
 if(!query.loading&&!query.error&&!query.data?.length)return null;
 return <Card title="Save an authorized location"><div className="stack">{query.loading&&<p>Loading permitted targets…</p>}{query.error&&<p role="alert">{query.error}</p>}<Select label="Location record" placeholder="Choose permitted record" value={targetId} options={(query.data??[]).map(t=>({value:`${t.kind}:${t.id}`,label:`${MAP_LABELS[t.kind]} · ${t.title}`}))} onChange={e=>{setTargetId(e.target.value);const t=query.data?.find(t=>`${t.kind}:${t.id}`===e.target.value);setTarget(t);setShared(t?.shared??false);setRadius(String(t?.radius_m??0));setSuccess('');}}/>
 {target?.kind==='resource'&&<label className="database-map-layer"><input type="checkbox" checked={shared} onChange={e=>setShared(e.target.checked)}/>Share this resource location with approved community members</label>}
 {target?.kind==='team'&&<p>This saves a manually reported position for an approved rescue team, visible only to its authorized members and coordinators. It does not start GPS tracking.</p>}
 {target?.kind==='zone'&&<><Input label="Declared affected-area radius (metres)" type="number" min={0} max={100000} value={radius} onChange={e=>setRadius(e.target.value)}/><p>Zero records a point only. Saving updates the published alert and sends in-app notifications.</p></>}
 <Button disabled={!point||!target||busy||query.loading||!query.data?.some(t=>t.id===target.id&&t.kind===target.kind)} onClick={()=>void save()}>{busy?'Saving location…':'Save selected location'}</Button><Button onClick={()=>{setTarget(undefined);setTargetId('');onSaved();}}>Refresh location targets</Button>{error&&<p role="alert">{error}</p>}{success&&<p role="status">{success}</p>}
 </div></Card>;
}

import {useRef,useState} from 'react';
import {Button,Card,EmergencyBanner,Input,LoadingState,Modal,Select,StatusBadge} from '@/components/ui';
import {EmergencyContactPanel} from '@/components/account/EmergencyContactPanel';
import {useAuth} from '@/layout/AuthContext';
import {PageContainer} from '@/layout/PageContainer';
import {incidentRpc,label,type ResponsePage} from '@/lib/incidentBackend';
import {RESOURCE_CATEGORIES,fulfilAllocation,saveResource,stockTone,validateResource,type Allocation,type InventoryDetail,type InventoryRecord,type Page,type ResourceDraft,type ShelterRecord} from '@/lib/logisticsBackend';
import {useLogisticsQuery} from './useLogisticsQuery';
import '@/styles/logistics.css';

export function LiveResources({dashboard=false}:{dashboard?:boolean}){
 const {membership,role,session}=useAuth();const [search,setSearch]=useState('');const [category,setCategory]=useState('');const [status,setStatus]=useState('');const [sort,setSort]=useState('updated');const [page,setPage]=useState(0);const [rev,setRev]=useState(0);const [editor,setEditor]=useState<InventoryRecord|'new'|null>(null);const [detail,setDetail]=useState<string|null>(null);const [message,setMessage]=useState('');
 const result=useLogisticsQuery<Page<InventoryRecord>>('list_inventory',{p_community:membership?.community_id,p_page:page,p_search:search,p_category:category,p_status:status,p_sort:sort},rev);
 const change=(set:(v:string)=>void,v:string)=>{set(v);setPage(0);};const saved=()=>{setRev(r=>r+1);setMessage('Inventory changes saved to the database.');};
 return <PageContainer title={dashboard?'Resource provider Dashboard':'Resource inventory'} description="Real inventory for your verified community. Use filters to search your authorized records."><div className="stack">
 <p role="status">{result.loading?'Loading database records…':result.error?'Backend unavailable':'Live database'} · Quantities are application records, not confirmed emergency deliveries.</p>
 {message&&<p role="status">{message}</p>}<div className="logistics-actions"><Button onClick={()=>setEditor('new')}>Add resource</Button><Button onClick={()=>setRev(r=>r+1)}>Refresh inventory</Button></div>
 <div className="form-grid"><Input label="Search resource or location" value={search} onChange={e=>change(setSearch,e.target.value)}/><Select label="Category" value={category} onChange={e=>change(setCategory,e.target.value)} options={[{value:'',label:'All categories'},...RESOURCE_CATEGORIES.map(value=>({value,label:label(value)}))]}/>
 <Select label="Stock filter" value={status} onChange={e=>change(setStatus,e.target.value)} options={[{value:'',label:'All stock'},...['available','limited','unavailable','low_stock','expiring','expired'].map(value=>({value,label:label(value)}))]}/><Select label="Sort inventory" value={sort} onChange={e=>change(setSort,e.target.value)} options={[{value:'updated',label:'Recently updated'},{value:'name',label:'Name'},{value:'remaining',label:'Least remaining'}]}/></div>
 {result.loading&&<LoadingState label="Loading inventory…"/>}{result.error&&<EmergencyBanner status="high" title="Inventory unavailable">{result.error}</EmergencyBanner>}
 {result.data?.records.length===0&&<Card title="No matching resources" description="Add your first resource or change filters. No sample records are substituted."/>}
 <div className="logistics-grid">{result.data?.records.map(r=><Card key={r.id} title={r.name} description={`${label(r.category)} · ${r.provider_name}`}><div className="stack">
 <p><StatusBadge status={stockTone(r)}/> {label(r.availability)}{r.remaining_quantity===0?' · Out of stock':r.low_stock?' · Low stock':''}{r.expired?' · Expired — new allocations blocked':r.expiring?' · Expires within 30 days':''}</p>
 <dl className="logistics-facts"><dt>Total accounted stock</dt><dd>{r.total_quantity} {r.unit}</dd><dt>Allocated (incl. fulfilled)</dt><dd>{r.allocated_quantity}</dd><dt>Fulfilled</dt><dd>{r.fulfilled_quantity}</dd><dt>Remaining</dt><dd>{r.remaining_quantity}</dd><dt>Location</dt><dd>{r.location||'Not supplied'}</dd><dt>Expiry</dt><dd>{r.expires_on||'Not applicable'}</dd></dl>
 <progress aria-label={`${r.name} remaining stock`} max={Math.max(1,r.total_quantity)} value={r.remaining_quantity}/><time dateTime={r.updated_at}>Updated {new Date(r.updated_at).toLocaleString()}</time>
 <div className="logistics-actions"><Button onClick={()=>setEditor(r)}>Update inventory</Button><Button onClick={()=>setDetail(r.id)}>{role==='coordinator'?'Requests, allocations and history':'Allocation requests and history'}</Button></div>
 </div></Card>)}</div>
 {result.data&&<Pager page={page} total={result.data.total} onPage={setPage}/>}
 {editor&&<ResourceEditor key={`${session?.user.id}:${editor==='new'?'new':editor.id}`} resource={editor==='new'?undefined:editor} onClose={()=>setEditor(null)} onSaved={()=>{setEditor(null);saved();}}/>}
 {detail&&<ResourceDetails key={`${session?.user.id}:${detail}`} id={detail} onClose={()=>setDetail(null)} onSaved={saved}/>}
 {dashboard&&<EmergencyContactPanel/>}</div></PageContainer>;
}
export function Pager({page,total,onPage}:{page:number;total:number;onPage:(page:number)=>void}){return <nav className="logistics-actions" aria-label="Record pages"><Button disabled={page===0} onClick={()=>onPage(page-1)}>Previous</Button><span>Page {page+1} · {total} records</span><Button disabled={(page+1)*20>=total} onClick={()=>onPage(page+1)}>Next</Button></nav>;}
function ResourceEditor({resource,onClose,onSaved}:{resource?:InventoryRecord;onClose:()=>void;onSaved:()=>void}){
 const {session,membership,role}=useAuth();const coordinator=role==='coordinator';const [draft,setDraft]=useState<ResourceDraft>({name:resource?.name||'',category:resource?.category||'other',provider_id:resource?.provider_id||(coordinator?'':session?.user.id||''),total_quantity:String(resource?.total_quantity||0),unit:resource?.unit||'items',location:resource?.location||'',expires_on:resource?.expires_on||'',availability:resource?.availability||'available',low_stock_threshold:String(resource?.low_stock_threshold??10)});
 const [errors,setErrors]=useState<ReturnType<typeof validateResource>>({});const [error,setError]=useState('');const [busy,setBusy]=useState(false);const lock=useRef(false);const id=useRef(resource?.id||crypto.randomUUID());
 const providers=useLogisticsQuery<{id:string;name:string}[]>('inventory_providers',{p_community:membership?.community_id},0,coordinator&&!resource);
 const set=(k:keyof ResourceDraft,v:string)=>setDraft(d=>({...d,[k]:v}));
 async function save(){if(lock.current||!session||!membership?.community_id)return;const invalid=validateResource(draft);setErrors(invalid);if(Object.keys(invalid).length)return;lock.current=true;setBusy(true);setError('');try{await saveResource(session,membership.community_id,id.current,resource?.updated_at||null,draft);onSaved();}catch(e){setError(e instanceof Error?e.message:'Save not confirmed. Refresh inventory before retrying.');}finally{lock.current=false;setBusy(false);}}
 const field=(key:keyof ResourceDraft,title:string,type='text')=><Input label={title} required={['name','total_quantity','unit'].includes(key)} disabled={key==='unit'&&!!resource?.allocated_quantity} type={type} value={draft[key]} error={errors[key]} onChange={e=>set(key,e.target.value)}/>;
 return <Modal open title={resource?'Update inventory':'Add resource'} onClose={()=>{if(!busy)onClose();}}><div className="stack">{error&&<p role="alert">{error} Close and refresh inventory if the outcome is uncertain.</p>}
 <fieldset disabled={busy} className="logistics-editor"><div className="form-grid">{field('name','Resource name *')}<Select label="Category *" value={draft.category} options={RESOURCE_CATEGORIES.map(value=>({value,label:label(value)}))} onChange={e=>set('category',e.target.value)}/>
 {coordinator&&!resource&&<Select label="Approved provider *" value={draft.provider_id} placeholder="Choose provider" options={(Array.isArray(providers.data)?providers.data:[]).map(p=>({value:p.id,label:p.name}))} onChange={e=>set('provider_id',e.target.value)}/>}
 {field('total_quantity','Total stock accounted for *','number')}{field('unit','Unit *')}{field('location','Storage / location')}{field('expires_on','Expiry date','date')}{field('low_stock_threshold','Low-stock threshold','number')}
 <Select label="Availability" value={draft.availability} options={['available','limited','unavailable'].map(value=>({value,label:label(value)}))} onChange={e=>set('availability',e.target.value)}/></div></fieldset>
 <p>Total includes existing allocated and fulfilled units. Remaining = total − allocated. Reduce an allocation to release unfulfilled stock.</p>{providers.error&&coordinator&&<p role="alert">{providers.error}</p>}
 <Button disabled={busy} onClick={()=>void save()}>{busy?'Saving…':'Save resource'}</Button></div></Modal>;
}
function ResourceDetails({id,onClose,onSaved}:{id:string;onClose:()=>void;onSaved:()=>void}){
 const {role}=useAuth();const [page,setPage]=useState(0);const [rev,setRev]=useState(0);const [message,setMessage]=useState('');const data=useLogisticsQuery<InventoryDetail>('inventory_detail',{p_id:id,p_page:page},rev);
 const saved=()=>{setRev(v=>v+1);setMessage('Allocation changes saved.');onSaved();};
 return <Modal open title="Resource requests, allocations and history" onClose={onClose} size="lg"><div className="stack">{data.loading&&<LoadingState label="Loading allocations…"/>}{data.error&&<p role="alert">{data.error}</p>}{message&&<p role="status">{message}</p>}
 <Button onClick={()=>setRev(v=>v+1)}>Refresh allocations</Button>
 {data.data&&<><p>{data.data.resource.name} · {data.data.resource.remaining_quantity} {data.data.resource.unit} remaining</p>
 {role==='coordinator'&&<AllocationForm resource={data.data.resource} onSaved={saved}/>}
 <h3>Allocation requests / fulfilment</h3>{data.data.allocations.length===0&&<p>No allocation requests on this page.</p>}
 {data.data.allocations.map(a=><AllocationRow key={`${a.id}:${a.updated_at}`} allocation={a} resource={data.data!.resource} onSaved={saved}/>)}
 <h3>Inventory and allocation history</h3>{data.data.history.length===0&&<p>No recorded changes on this page.</p>}<ol>{data.data.history.map(h=><li key={h.id}><strong>{label(h.action)}</strong> · {new Date(h.created_at).toLocaleString()}<p>{Object.entries(h.details).filter(([k])=>k!=='link_id').map(([k,v])=>`${label(k)}: ${String(v)}`).join(' · ')}</p><small>User: {h.actor_id||'System'}</small></li>)}</ol>
 <div className="logistics-actions"><Button disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous details</Button><span>Details page {page+1}</span><Button disabled={!data.data.more} onClick={()=>setPage(p=>p+1)}>Next details</Button></div></>}
 </div></Modal>;
}
function AllocationRow({allocation:a,resource,onSaved}:{allocation:Allocation;resource:InventoryRecord;onSaved:()=>void}){
 const {session,role}=useAuth();const [total,setTotal]=useState(String(a.fulfilled_quantity));const [quantity,setQuantity]=useState(String(a.quantity));const [busy,setBusy]=useState(false);const [error,setError]=useState('');const lock=useRef(false);
 async function save(fulfil:boolean){if(!session||lock.current)return;lock.current=true;setBusy(true);setError('');try{
 if(fulfil)await fulfilAllocation(session,a,total);else {if(!/^\d+$/.test(quantity))throw new Error('Enter a nonnegative whole allocation.');await incidentRpc(session,'allocate_resource',{p_resource:resource.id,p_kind:a.kind,p_target:a.target_id,p_quantity:Number(quantity),p_expected:a.updated_at});}onSaved();
 }catch(e){setError(e instanceof Error?e.message:'Update failed.');}finally{lock.current=false;setBusy(false);}}
 return <Card title={a.reference} description={`${a.title} · ${a.location}`}><div className="stack"><p>{label(a.status)} · {a.quantity} allocated · {a.fulfilled_quantity} fulfilled</p>
 <Input label="Cumulative fulfilled quantity" type="number" min={a.fulfilled_quantity} max={a.quantity} value={total} onChange={e=>setTotal(e.target.value)}/><Button disabled={busy} onClick={()=>void save(true)}>Record fulfilment</Button>
 {role==='coordinator'&&<><Input label="Revised total allocation (0 releases unfulfilled stock)" type="number" min={a.fulfilled_quantity} value={quantity} onChange={e=>setQuantity(e.target.value)}/><Button disabled={busy} onClick={()=>void save(false)}>Revise allocation</Button></>}{error&&<p role="alert">{error} Refresh allocations if the record changed.</p>}</div></Card>;
}
function AllocationForm({resource,onSaved}:{resource:InventoryRecord;onSaved:()=>void}){
 const {session,membership}=useAuth();const [kind,setKind]=useState('operation');const [search,setSearch]=useState('');const [page,setPage]=useState(0);const [target,setTarget]=useState('');const [quantity,setQuantity]=useState('1');const [busy,setBusy]=useState(false);const [error,setError]=useState('');const lock=useRef(false);
 const operations=useLogisticsQuery<ResponsePage|Page<ShelterRecord>>(kind==='shelter'?'list_shelters':'list_response_matrix',{p_community:membership?.community_id,p_page:page,p_search:search});
 const records=operations.data?.records||[];
 async function save(){if(!session||lock.current)return;setError('');if(!target||!/^\d+$/.test(quantity)||Number(quantity)<1){setError('Choose a request or shelter and a positive whole quantity.');return;}lock.current=true;setBusy(true);const [type,id]=target.split(':');try{await incidentRpc(session,'allocate_resource',{p_resource:resource.id,p_kind:type,p_target:id,p_quantity:Number(quantity),p_expected:null});onSaved();}catch(e){setError(e instanceof Error?e.message:'Allocation failed.');}finally{lock.current=false;setBusy(false);}}
 return <details><summary>Review incoming assistance requests / allocate resources</summary><div className="stack logistics-editor"><p>These are actual incident/help assistance records and approved shelters. No separate stock-order intake is simulated.</p>
 <Select label="Allocation destination" value={kind} options={[{value:'operation',label:'Incident or help request'},{value:'shelter',label:'Shelter'}]} onChange={e=>{setKind(e.target.value);setTarget('');setPage(0);}}/>
 <Input label="Search request reference or location" value={search} onChange={e=>{setSearch(e.target.value);setPage(0);setTarget('');}}/>
 <Select label="Request / shelter" value={target} placeholder="Choose destination" options={records.filter(r=>'is_approved'in r?r.is_approved&&r.status!=='closed':!['closed','resolved','provided'].includes(r.status)).map(r=>({value:'kind'in r?`${r.kind}:${r.id}`:`shelter:${r.id}`,label:'reference'in r?`${r.reference} · ${r.title} · ${r.assistance||r.category}`:`${r.name} · ${r.address}`}))} onChange={e=>setTarget(e.target.value)}/>
 {operations.loading&&<p>Loading requests…</p>}{operations.error&&<p role="alert">{operations.error}</p>}{operations.data&&<Pager page={page} total={operations.data.total} onPage={p=>{setPage(p);setTarget('');}}/>}
 <Input label="Quantity to allocate" type="number" min={1} max={resource.remaining_quantity} value={quantity} onChange={e=>setQuantity(e.target.value)}/>
 <Button disabled={busy||resource.expired||resource.availability==='unavailable'} onClick={()=>void save()}>Allocate resource</Button>{error&&<p role="alert">{error} Existing allocations are revised in the list below.</p>}</div></details>;
}

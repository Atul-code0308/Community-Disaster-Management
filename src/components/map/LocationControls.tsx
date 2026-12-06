import {useEffect,useRef,useState} from 'react';
import {Button,Input} from '@/components/ui';
import {geocodingConfigured,requestBrowserLocation,reverseGeocode,searchAddress,validPoint,type AddressResult,type GeoPoint} from '@/lib/locationServices';
export function LocationControls({point,onChoose}:{point?:GeoPoint|null;onChoose:(p:GeoPoint,address?:string)=>void}){
 const [search,setSearch]=useState('');const [results,setResults]=useState<AddressResult[]>([]);const [error,setError]=useState('');const [busy,setBusy]=useState(false);const active=useRef(true);const locked=useRef(false);const controller=useRef<AbortController|null>(null);
 useEffect(()=>{active.current=true;return()=>{active.current=false;controller.current?.abort();};},[]);
 async function run(action:'search'|'reverse'|'locate'){if(locked.current)return;locked.current=true;setBusy(true);setError('');setResults([]);controller.current?.abort();controller.current=new AbortController();try{
 if(action==='locate'){const p=await requestBrowserLocation();if(active.current)onChoose(p);}else{const data=action==='search'?await searchAddress(search,controller.current.signal):await reverseGeocode(point!,controller.current.signal);if(active.current){setResults(data);if(!data.length)setError('No matching address found. Select a point or enter coordinates.');}}
 }catch(e){if(active.current)setError((e as Error).message);}finally{locked.current=false;if(active.current)setBusy(false);}}
 return <div className="database-location-controls stack"><div className="database-map-search"><Input label="Search address" value={search} maxLength={300} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void run('search');}}} onChange={e=>setSearch(e.target.value)}/><Button disabled={busy||!geocodingConfigured()} onClick={()=>void run('search')}>Find address</Button></div>
 <p className="form-note">{geocodingConfigured()?'Submitting a search or reverse lookup sends that address or selected point to Geoapify. Private database markers are never geocoded automatically.':'Address lookup is not configured. Map selection and coordinate entry still work.'} <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geocoding by Geoapify</a> / <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>.</p>
 <div className="database-map-actions"><Button disabled={busy} onClick={()=>void run('locate')}>Use my location (ask permission)</Button><Button disabled={busy||!point||!validPoint(point)||!geocodingConfigured()} onClick={()=>void run('reverse')}>Look up selected address</Button></div>
 {busy&&<p role="status">Finding location…</p>}{error&&<p role="alert">{error}</p>}{results.length>0&&<ul aria-label="Address results">{results.map((r,i)=><li key={`${r.lat}:${r.lng}:${i}`}><Button onClick={()=>{onChoose(r,r.label);setResults([]);}}>{r.label}</Button></li>)}</ul>}
 </div>;
}

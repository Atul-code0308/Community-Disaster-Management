import {lazy,Suspense,useState} from 'react';
import {Button} from '@/components/ui';
import {LocationControls} from './LocationControls';
import {validPoint,type GeoPoint} from '@/lib/locationServices';
const Surface=lazy(()=>import('./LeafletSurface').then(m=>({default:m.LeafletSurface})));
/** Controlled picker: parent forms persist coordinates through their existing authorized submit flow. */
export function LocationPicker({latitude,longitude,onChoose,disabled=false}:{latitude:string;longitude:string;onChoose:(p:GeoPoint,address?:string)=>void;disabled?:boolean}){
 const [open,setOpen]=useState(false);const [focus,setFocus]=useState<GeoPoint|null>(null);const p=latitude!==''&&longitude!==''?{lat:Number(latitude),lng:Number(longitude)}:null;const point=p&&validPoint(p)?p:null;
 const choose=(value:GeoPoint,address?:string)=>{setFocus(value);onChoose(value,address);};
 return <div className="stack"><Button disabled={disabled} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?'Hide location map':'Choose location on map'}</Button>{open&&!disabled&&<><LocationControls point={point} onChoose={choose}/><Suspense fallback={<p>Loading location map…</p>}><Surface point={point} focus={focus??point} onPick={choose}/></Suspense><p role="status">{point?`Selected ${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}. Saved only when you submit this form.`:'Select a point on the map. No location has been selected.'}</p></>}</div>;
}

import {useEffect,useRef,useState} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {MAP_LABELS,MAP_SYMBOLS,type DatabaseMapRecord} from '@/lib/mapBackend';
import {normalizeBounds,tileConfig,validPoint,wrapLongitude,type GeoPoint,type MapBounds} from '@/lib/locationServices';
import './liveMap.css';
interface Props{records?:DatabaseMapRecord[];point?:GeoPoint|null;focus?:GeoPoint|null;onPick?:(p:GeoPoint)=>void;onBounds?:(b:MapBounds)=>void;onSelect?:(r:DatabaseMapRecord)=>void;autoFit?:boolean}
export function LeafletSurface({records=[],point,focus,onPick,onBounds,onSelect,autoFit=false}:Props){
 const node=useRef<HTMLDivElement>(null);const map=useRef<L.Map|null>(null);const markers=useRef<L.LayerGroup|null>(null);const selection=useRef<L.LayerGroup|null>(null);const callbacks=useRef({onPick,onBounds,onSelect});callbacks.current={onPick,onBounds,onSelect};const fitted=useRef(false);const rendered=useRef(new Map<string,{signature:string;marker:L.Marker;area?:L.Circle}>());const [tileError,setTileError]=useState('');
 useEffect(()=>{
  if(!node.current)return;const instance=L.map(node.current,{center:[20,0],zoom:2,minZoom:2,maxZoom:19,worldCopyJump:true,scrollWheelZoom:false});map.current=instance;markers.current=L.layerGroup().addTo(instance);selection.current=L.layerGroup().addTo(instance);
  const config=tileConfig();if(config.error)setTileError(config.error);else{
   const attr=document.createElement('span');if(config.osm){const a=document.createElement('a');a.href='https://www.openstreetmap.org/copyright';a.textContent='© OpenStreetMap contributors';a.target='_blank';a.rel='noopener noreferrer';attr.append(a);}else attr.textContent=config.attribution!;
   const tiles=L.tileLayer(config.url!,{attribution:attr.outerHTML,maxZoom:19,updateWhenIdle:true,keepBuffer:0,referrerPolicy:'strict-origin-when-cross-origin'}).addTo(instance);
   tiles.on('tileerror',()=>setTileError('Base map tiles unavailable. Authorized markers and coordinate selection remain available.'));
  }
  L.control.scale({imperial:false}).addTo(instance);
  const bounds=()=>{const b=instance.getBounds();callbacks.current.onBounds?.(normalizeBounds(b.getSouth(),b.getWest(),b.getNorth(),b.getEast()));};
  const click=(event:L.LeafletMouseEvent)=>{const p={lat:event.latlng.lat,lng:wrapLongitude(event.latlng.lng)};if(validPoint(p))callbacks.current.onPick?.(p);};
  instance.on('moveend',bounds);instance.on('click',click);bounds();const observer=new ResizeObserver(()=>instance.invalidateSize());observer.observe(node.current);
  return()=>{observer.disconnect();instance.remove();map.current=null;markers.current=null;selection.current=null;rendered.current.clear();};
 },[]);
 useEffect(()=>{const m=map.current,g=markers.current;if(!m||!g)return;const positions:L.LatLngTuple[]=[];const keys=new Set(records.map(r=>`${r.kind}:${r.id}`));for(const [key,entry] of rendered.current){if(!keys.has(key)){g.removeLayer(entry.marker);if(entry.area)g.removeLayer(entry.area);rendered.current.delete(key);}}
 for(const record of records){if(!validPoint({lat:record.latitude,lng:record.longitude}))continue;const pos:L.LatLngTuple=[record.latitude,record.longitude];positions.push(pos);const key=`${record.kind}:${record.id}`;const signature=JSON.stringify(record);const existing=rendered.current.get(key);if(existing?.signature===signature)continue;if(existing){g.removeLayer(existing.marker);if(existing.area)g.removeLayer(existing.area);}
 const icon=L.divIcon({className:`database-map-icon map-kind-${record.kind} ${['closed','expired','resolved','unavailable','off_duty'].includes(record.status)?'map-position-inactive':''}`,html:`<span>${MAP_SYMBOLS[record.kind]}</span>`,iconSize:[32,32],iconAnchor:[16,16]});
 const popup=document.createElement('div');const title=document.createElement('strong');title.textContent=record.title;popup.append(title);const detail=document.createElement('p');detail.textContent=`${MAP_LABELS[record.kind]} · ${record.status} · ${record.severity} · ${record.location||'Location recorded'} · Updated ${new Date(record.updated_at).toLocaleString()}`;popup.append(detail);
 const button=document.createElement('button');button.type='button';button.className='btn';button.textContent='View record details';button.onclick=()=>callbacks.current.onSelect?.(record);if(onSelect)popup.append(button);
 const marker=L.marker(pos,{icon,title:`${MAP_LABELS[record.kind]}: ${record.title}`,alt:record.title,keyboard:true}).bindPopup(popup,{autoPan:true,maxWidth:260,autoPanPadding:[16,16]}).addTo(g);
 const area=record.kind==='zone'&&record.status==='published'&&record.radius_m>0?L.circle(pos,{radius:record.radius_m,color:'#b91c1c',weight:2,fillOpacity:.12,interactive:false}).addTo(g):undefined;rendered.current.set(key,{signature,marker,area});
 }
 if(autoFit&&!fitted.current&&positions.length){fitted.current=true;m.fitBounds(L.latLngBounds(positions),{padding:[40,40],maxZoom:13,animate:false});}
 },[records,autoFit,onSelect]);
 useEffect(()=>{const g=selection.current;if(!g)return;g.clearLayers();if(point&&validPoint(point))L.circleMarker([point.lat,point.lng],{radius:9,color:'#0f172a',fillColor:'#fff',fillOpacity:1,weight:3}).bindTooltip('Selected point — not saved automatically').addTo(g);},[point]);
 useEffect(()=>{if(focus&&validPoint(focus))map.current?.setView([focus.lat,focus.lng],14);},[focus]);
 return <div className="database-map-wrap">{tileError&&<p role="status" className="database-map-warning">{tileError}</p>}<div ref={node} className="database-map-surface" role="region" aria-label="Interactive location map"/><p className="form-note">Drag to pan; use +/− to zoom. Map selection does not save or share a position.</p></div>;
}

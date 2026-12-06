export interface GeoPoint {lat:number;lng:number}
export interface AddressResult extends GeoPoint {label:string}
export interface MapBounds {south:number;west:number;north:number;east:number}
export const validPoint=(p:GeoPoint)=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180;
export function distanceMeters(a:GeoPoint,b:GeoPoint){if(!validPoint(a)||!validPoint(b))throw new Error('Invalid coordinates.');const r=Math.PI/180;const h=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lng-a.lng)*r/2)**2;return 6371008.8*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));}
export const wrapLongitude=(v:number)=>((v+180)%360+360)%360-180;
export function normalizeBounds(south:number,west:number,north:number,east:number):MapBounds{return {south:Math.max(-90,south),north:Math.min(90,north),west:east-west>=360?-180:wrapLongitude(west),east:east-west>=360?180:wrapLongitude(east)};}
const env=import.meta.env as ImportMetaEnv&{VITE_MAP_TILE_URL?:string;VITE_MAP_TILE_ATTRIBUTION?:string;VITE_GEOAPIFY_KEY?:string};
export function tileConfig(){const url=env.VITE_MAP_TILE_URL?.trim()||'https://tile.openstreetmap.org/{z}/{x}/{y}.png';if(url==='disabled')return {error:'Base map disabled. Coordinates and authorized record lists remain available.'};if(!url.startsWith('https://')||!['{z}','{x}','{y}'].every(t=>url.includes(t)))return {error:'Map tile provider is not configured correctly.'};const osm=url==='https://tile.openstreetmap.org/{z}/{x}/{y}.png';if(!osm&&!env.VITE_MAP_TILE_ATTRIBUTION?.trim())return {error:'Custom map tiles require provider attribution.'};return {url,attribution:osm?'OpenStreetMap contributors':env.VITE_MAP_TILE_ATTRIBUTION!,osm};}
export const geocodingConfigured=()=>!!env.VITE_GEOAPIFY_KEY?.trim();
let nextRequestAt=0;const cache=new Map<string,AddressResult[]>();
/** User-triggered requests only: no autocomplete, batch uploads, or automatic private-coordinate lookups. */
async function geocode(params:Record<string,string>,signal?:AbortSignal):Promise<AddressResult[]>{
 if(!geocodingConfigured())throw new Error('Address lookup is not configured. Enter coordinates or select a point on the map.');
 const key=JSON.stringify(params);const saved=cache.get(key);if(saved)return saved;
 if(Date.now()<nextRequestAt)throw new Error('Please wait before another address lookup.');nextRequestAt=Date.now()+1100;
 const url=new URL(`https://api.geoapify.com/v1/geocode/${params.text?'search':'reverse'}`);for(const [k,v]of Object.entries({...params,format:'json',limit:'5',apiKey:env.VITE_GEOAPIFY_KEY!}))url.searchParams.set(k,v);
 let response:Response;try{response=await fetch(url,{signal:signal?AbortSignal.any([signal,AbortSignal.timeout(12000)]):AbortSignal.timeout(12000),referrerPolicy:'strict-origin-when-cross-origin'});}catch(e){if(signal?.aborted)throw e;throw new Error('Address provider unavailable. You can still select coordinates manually.');}
 if(response.status===429){const retry=response.headers.get('Retry-After');const delay=retry?(Number.isFinite(Number(retry))?Number(retry)*1000:Date.parse(retry)-Date.now()):0;nextRequestAt=Date.now()+Math.max(60000,Number.isFinite(delay)?delay:0);throw new Error('Address provider rate limit reached. Wait at least one minute.');}
 if(!response.ok)throw new Error('Address lookup failed. Check provider configuration or try later.');
 let data;try{data=await response.json();}catch{throw new Error('Address provider returned an invalid response.');}const results=(Array.isArray(data?.results)?data.results:[]).filter((r:{lat:number;lon:number}|null)=>r&&validPoint({lat:r.lat,lng:r.lon})).slice(0,5).map((r:{lat:number;lon:number;formatted?:string})=>({lat:r.lat,lng:r.lon,label:r.formatted||`${r.lat}, ${r.lon}`}));
 if(cache.size>=50)cache.delete(cache.keys().next().value!);cache.set(key,results);return results;
}
export const searchAddress=(text:string,signal?:AbortSignal)=>{if(text.trim().length<3||text.length>300)return Promise.reject(new Error('Enter an address of 3–300 characters.'));return geocode({text:text.trim()},signal);};
export const reverseGeocode=(p:GeoPoint,signal?:AbortSignal)=>validPoint(p)?geocode({lat:String(p.lat),lon:String(p.lng)},signal):Promise.reject(new Error('Invalid coordinates.'));
/** Call only after a direct user action. Permission failure never creates a simulated location. */
export function requestBrowserLocation():Promise<GeoPoint>{return new Promise((resolve,reject)=>{if(!navigator.geolocation){reject(new Error('Location is unavailable in this browser.'));return;}let finished=false;const timer=setTimeout(()=>{finished=true;reject(new Error('Location request timed out. Try again or select a point manually.'));},15000);navigator.geolocation.getCurrentPosition(position=>{if(finished)return;finished=true;clearTimeout(timer);const p={lat:position.coords.latitude,lng:position.coords.longitude};if(!validPoint(p))reject(new Error('The browser returned invalid coordinates.'));else resolve(p);},e=>{if(finished)return;finished=true;clearTimeout(timer);reject(new Error(e.code===1?'Location permission was not granted. Select a point manually.':'Your location could not be determined.'));},{enableHighAccuracy:false,timeout:12000,maximumAge:30000});});}

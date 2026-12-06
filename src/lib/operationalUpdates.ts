import {useSyncExternalStore} from 'react';
// Invalidations contain no record data. The existing shared provider owns the only socket.
let revision=0;
const listeners=new Set<()=>void>();
export function invalidateOperationalQueries(){revision++;listeners.forEach(fn=>fn());}
function subscribe(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};}
export function useOperationalRevision(){return useSyncExternalStore(subscribe,()=>revision,()=>0);}

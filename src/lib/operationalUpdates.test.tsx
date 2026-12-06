import {act,render,screen} from '@testing-library/react';
import {expect,it} from 'vitest';
import {invalidateOperationalQueries,useOperationalRevision} from './operationalUpdates';
function View(){const n=useOperationalRevision();return <output>{n}</output>;}
it('shares operational invalidations and supports cleanup without record payloads',()=>{const view=render(<View/>);const previous=Number(screen.getByRole('status').textContent);act(()=>invalidateOperationalQueries());expect(screen.getByRole('status')).toHaveTextContent(String(previous+1));view.unmount();expect(()=>invalidateOperationalQueries()).not.toThrow();});

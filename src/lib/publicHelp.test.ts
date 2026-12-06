import { afterEach, describe, expect, it, vi } from 'vitest';
import { newTrackingSecret, validatePublicHelp, type PublicHelpDraft } from './publicHelp';

const good:PublicHelpDraft={organizationId:'org-uuid',communityId:'community-uuid',name:'Jordan Example',phone:'+1 (555) 010-1234',location:'42 Pine Road',latitude:'',longitude:'',type:'medical',description:'A resident needs urgent help after a fall.',people:'2',urgency:'high',injuries:'Possible arm injury',specialAssistance:'Wheelchair access'};
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});

describe('public emergency help validation and transport',()=>{
  it('accepts a valid request and rejects missing or malformed phone numbers',()=>{
    expect(validatePublicHelp(good)).toEqual({});
    expect(validatePublicHelp({...good,phone:''}).phone).toMatch(/valid phone number/i);
    expect(validatePublicHelp({...good,phone:'12AB'}).phone).toMatch(/valid phone number/i);
  });
  it('validates people and coordinate pairs on the browser side',()=>{
    expect(validatePublicHelp({...good,people:'0'}).people).toBeTruthy();
    expect(validatePublicHelp({...good,latitude:'40.2',longitude:''}).latitude).toMatch(/incomplete/i);
    expect(validatePublicHelp({...good,latitude:'40.2',longitude:'-73.8'})).toEqual({});
  });
  it('creates a 256-bit url-safe tracking secret',()=>{
    const secret=newTrackingSecret();
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(new Set(secret).size).toBeGreaterThan(20);
  });
});

import {afterEach,expect,it,vi} from 'vitest';
import {analyticsRangeError,percent} from './analyticsBackend';
afterEach(()=>vi.useRealTimers());
it('accepts all-time and valid inclusive ranges',()=>{vi.useFakeTimers();vi.setSystemTime(new Date('2026-11-12T01:00Z'));expect(analyticsRangeError('','')).toBe('');expect(analyticsRangeError('2026-01-01','2026-01-31')).toBe('');});
it('rejects partial, impossible, reversed, excessive and future ranges',()=>{vi.useFakeTimers();vi.setSystemTime(new Date('2026-11-12T01:00Z'));for(const [a,b] of [['2026-01-01',''],['2026-02-30','2026-03-01'],['2026-03-01','2026-01-01'],['2024-01-01','2026-01-01'],['2026-11-12','2026-11-13']])expect(analyticsRangeError(a,b)).not.toBe('');});
it('formats ratios without dividing by zero',()=>{expect(percent(0,0)).toBe(0);expect(percent(5,20)).toBe(25);expect(percent(7,10)).toBe(70);});

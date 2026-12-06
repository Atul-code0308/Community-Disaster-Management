/**
 * Where the numbers on a dashboard come from. EVERYTHING in this build is simulated, so this is 'demo'.
 * When a real backend is connected, switch it to 'live' (or derive it per request): the banner, the badges and the dashed
 * "demo" styling on the Team Member Dashboard all follow this one value, so demo and live data can never look the same.
 */
export type DataSource = 'demo' | 'live';
export const DATA_SOURCE: DataSource = 'demo';
export const DATA_SOURCE_LABEL: Record<DataSource, string> = { demo: 'DEMO DATA', live: 'LIVE DATA' };

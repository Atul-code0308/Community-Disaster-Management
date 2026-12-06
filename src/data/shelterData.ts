/** Shelter contact details, keyed by the Dashboard's shelter ids (same ids as the Live Map). All fictional. */
export interface ShelterContact { name: string; role: string; phone: string; hours: string }

export const SHELTER_CONTACTS: Record<string, ShelterContact> = {
  'S-1': { name: 'Maria Okafor', role: 'Shelter manager', phone: '555-0142', hours: '24 hours' },
  'S-2': { name: 'Daniel Brooks', role: 'Shelter manager', phone: '555-0156', hours: '24 hours' },
  'S-3': { name: 'Priya Nair', role: 'Duty coordinator', phone: '555-0163', hours: '24 hours' },
  'S-4': { name: 'Fr. Tomas Reyes', role: 'Parish coordinator', phone: '555-0171', hours: '07:00–22:00' },
  'S-5': { name: 'Helen Wu', role: 'Library manager', phone: '555-0188', hours: 'On call' },
  'S-6': { name: 'Grace Mbeki', role: 'School principal', phone: '555-0194', hours: 'On call' },
  'H-1': { name: 'Samir Haddad', role: 'Hall manager', phone: '555-0211', hours: 'On call' },
  'H-2': { name: 'Rev. Ana Lopes', role: 'Annex coordinator', phone: '555-0222', hours: 'On call' },
  'H-3': { name: 'Chloe Barnes', role: 'Shelter manager', phone: '555-0233', hours: '24 hours' },
  'T-1': { name: 'Louis Dupont', role: 'Town hall duty officer', phone: '555-0301', hours: 'On call' },
  'T-2': { name: 'Ingrid Solberg', role: 'School principal', phone: '555-0312', hours: 'On call' },
};

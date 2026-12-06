/**
 * Mock inventory per community. The four categories the Dashboard shows (water, medical supplies, rescue vehicles,
 * ambulances) add up exactly to the Dashboard's own figures (checked by a test), so the two never disagree.
 */
import type { ManagedResource, ResourceCategory } from './resourceTypes';

const R = (id: string, category: ResourceCategory, name: string, unit: string, quantity: number, location: string,
  o: Partial<Pick<ManagedResource, 'reserved' | 'outOfService' | 'deployed' | 'lowAt' | 'note'>> = {}): ManagedResource =>
  ({ id, category, name, unit, quantity, location, reserved: 0, outOfService: 0, deployed: 0, ...o });

const riverside: ManagedResource[] = [
  R('RS-AMB-1', 'ambulance', 'Ambulances – Station 1', 'units', 3, 'Fire Station 1, Main Street', { deployed: 2 }),
  R('RS-AMB-2', 'ambulance', 'Ambulances – Station 2', 'units', 3, 'Northgate Station, North Gate Road', { deployed: 2 }),
  R('RS-AMB-3', 'ambulance', 'Reserve ambulances', 'units', 2, 'Riverside Hospital bay', { reserved: 1, note: 'One unit held for hospital transfers' }),
  R('RS-RV-1', 'rescue_vehicle', 'Rescue trucks', 'units', 5, 'Fire Station 1, Main Street', { deployed: 3 }),
  R('RS-RV-2', 'rescue_vehicle', 'Swift-water rescue boats', 'units', 4, 'Eastbank Boat Ramp', { deployed: 2 }),
  R('RS-RV-3', 'rescue_vehicle', 'High-water trucks', 'units', 2, 'Public Works Yard, Mill Road'),
  R('RS-RV-4', 'rescue_vehicle', 'Utility 4x4', 'units', 1, 'Public Works workshop', { outOfService: 1, note: 'Transmission repair, back tomorrow' }),
  R('RS-MED-1', 'medical', 'Medical kits – Central store', 'kits', 90, 'Central Medical Store, 12 Clinic Road', { reserved: 8, deployed: 70 }),
  R('RS-MED-2', 'medical', 'Medical kits – St. Mary\'s depot', 'kits', 40, 'St. Mary\'s Care Home', { deployed: 30 }),
  R('RS-MED-3', 'medical', 'Trauma kits – mobile cache', 'kits', 20, 'Medical Team 1 vehicle', { reserved: 20, note: 'Held for the field hospital set-up' }),
  R('RS-WAT-1', 'water', 'Drinking water – Central depot', 'L', 28000, 'Central Water Depot, Mill Road', { reserved: 2000, deployed: 22000 }),
  R('RS-WAT-2', 'water', 'Drinking water', 'L', 3240, 'Riverside Community Center', { deployed: 1820 }),
  R('RS-WAT-3', 'water', 'Drinking water – Northgate store', 'L', 8760, 'Northgate High School Gym', { deployed: 5780 }),
  R('RS-FOOD-1', 'food', 'Ready-to-eat meal packs', 'packs', 2400, 'Riverside Community Center kitchen', { deployed: 1500 }),
  R('RS-FOOD-2', 'food', 'Infant formula and baby food', 'packs', 300, 'Northgate High School Gym', { deployed: 240, note: 'Resupply requested from regional food bank' }),
  R('RS-EQ-1', 'equipment', 'Life jackets', 'pcs', 150, 'Eastbank Boat Ramp', { deployed: 60 }),
  R('RS-EQ-2', 'equipment', 'Dewatering pumps', 'units', 14, 'Public Works Yard, Mill Road', { deployed: 6, outOfService: 2 }),
  R('RS-EQ-3', 'equipment', 'Portable generators (5 kW)', 'units', 8, 'Public Works Yard, Mill Road', { deployed: 8 }),
  R('RS-EQ-4', 'equipment', 'Sandbags', 'bags', 6000, 'Canal Road depot', { deployed: 4200 }),
  R('RS-PER-1', 'personnel', 'Paramedics', 'people', 24, 'Fire Station 1 and Northgate Station', { deployed: 17 }),
  R('RS-PER-2', 'personnel', 'Swift-water technicians', 'people', 12, 'Fire Station 1, Main Street', { deployed: 9 }),
  R('RS-PER-3', 'personnel', 'Search and rescue volunteers', 'people', 60, 'Volunteer hub, Riverside Library', { reserved: 10, deployed: 22 }),
];

const hillcrest: ManagedResource[] = [
  R('HC-AMB-1', 'ambulance', 'Ambulances', 'units', 3, 'Hillcrest Community Clinic', { deployed: 1 }),
  R('HC-RV-1', 'rescue_vehicle', 'Rescue trucks', 'units', 4, 'Fire Station 5, Summit Road', { deployed: 1 }),
  R('HC-RV-2', 'rescue_vehicle', 'Slope-access vehicles', 'units', 2, 'Public Works depot, Crest Drive'),
  R('HC-MED-1', 'medical', 'Medical kits', 'kits', 100, 'Hillcrest Community Clinic', { reserved: 10, deployed: 20 }),
  R('HC-WAT-1', 'water', 'Drinking water', 'L', 30000, 'Valley Middle School', { reserved: 1000, deployed: 8000 }),
  R('HC-FOOD-1', 'food', 'Ready-to-eat meal packs', 'packs', 900, 'Valley Middle School', { deployed: 120 }),
  R('HC-EQ-1', 'equipment', 'Evacuation chairs', 'units', 10, 'Summit Church Annex', { deployed: 2 }),
  R('HC-EQ-2', 'equipment', 'Barriers and cones', 'pcs', 80, 'Public Works depot, Crest Drive', { deployed: 62, lowAt: 0.3 }),
  R('HC-PER-1', 'personnel', 'Volunteers', 'people', 72, 'Hillcrest Community Hall', { deployed: 9 }),
];

const harbor: ManagedResource[] = [
  R('HB-AMB-1', 'ambulance', 'Ambulances', 'units', 4, 'Harbor Town Hospital'),
  R('HB-RV-1', 'rescue_vehicle', 'Rescue trucks', 'units', 5, 'Harbor Fire Station 1, Dock Lane'),
  R('HB-RV-2', 'rescue_vehicle', 'Fireboat and rescue boats', 'units', 3, 'Harbor Front marina'),
  R('HB-MED-1', 'medical', 'Medical kits', 'kits', 120, 'Harbor Town Hospital', { deployed: 10 }),
  R('HB-WAT-1', 'water', 'Drinking water', 'L', 40000, 'Harbor Town Hall', { deployed: 6000 }),
  R('HB-FOOD-1', 'food', 'Ready-to-eat meal packs', 'packs', 1200, 'Lighthouse School Gym'),
  R('HB-EQ-1', 'equipment', 'Tide barriers', 'units', 30, 'Harbor Front depot', { reserved: 10 }),
  R('HB-PER-1', 'personnel', 'Volunteers', 'people', 90, 'Harbor Town Hall', { reserved: 8 }),
];

const INVENTORY: Record<string, ManagedResource[]> = { riverside, hillcrest, harbor };
export const getInventory = (communityId: string): ManagedResource[] => INVENTORY[communityId] ?? [];

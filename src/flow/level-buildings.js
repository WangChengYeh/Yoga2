// The building of a level on the town map (the person, 2026-12-11: 「每一個場地的外型不一樣」): one file for each venue in
// src/buildings/, listed in its index (npm run levels); and the player's own (town-registry.js).
import { BUILDINGS } from './town-registry.js?v=0.19.111';

/** The building for a venue: { group, sign, top, doorZ, doorH }. A venue without one gets the plain house of the first map. */
export function buildingFor(venue, paint) { return (BUILDINGS[venue] || BUILDINGS.house)(paint); }
export const BUILDING_STYLES = Object.freeze(Object.keys(BUILDINGS));

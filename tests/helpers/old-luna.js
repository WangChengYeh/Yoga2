// Tests that measure the old Grab3D Luna's own mesh and rig (its neck tilt, hand bones, mouth target, size budget).
// The bundled coach is now the ChatGPT avatar (2026-12-13, the person: 「GitHub 直接換掉Luna GLB」「那個限制是假的」);
// these stay for the old model and are to be re-checked against the new one.
import { readFileSync } from 'node:fs';
const meta = JSON.parse(readFileSync(new URL('../../public/models/luna-source.json', import.meta.url), 'utf8'));
export const oldLuna = /Grab3D/.test(meta.author || '') ? false : 'measures the old Grab3D Luna; the coach is now the ChatGPT avatar';

// Dump the exact command prompt the app sends, for each of the 34 test sentences.
import { readFileSync, writeFileSync } from 'node:fs';
const root = process.env.HOME + '/Documents/Claude/Yoga2';
const { aiCommandMessages } = await import(root + '/src/coach/talk/voice-controls.js');
const { cases } = JSON.parse(readFileSync(root + '/tests/voice-ai/cases.json', 'utf8'));
writeFileSync(process.env.HOME + '/Documents/Claude/runs/litert/prompts.json', JSON.stringify(cases.map(c => ({ text: c.text, expect: c.expect, messages: aiCommandMessages(c.text) })), null, 1));
console.log(cases.length, 'cases');

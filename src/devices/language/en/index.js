// English is on: src/index.html asks for this file before app.js, and only then. Every book of words is learned, then the page is watched.
import { drawInEnglish, hearWith, learn, watchPage } from '../index.js?v=0.21.10';
import { understand } from './hear.js?v=0.21.10';
import page from './page.js?v=0.21.10';
import devices from './devices.js?v=0.21.10';
import town from './town.js?v=0.21.10';
import lessons from './lessons.js?v=0.21.10';
import coach from './coach.js?v=0.21.10';
import pieces from './pieces.js?v=0.21.10';
import talk from './talk.js?v=0.21.10';
import shells from './shells.js?v=0.21.10';
import remote from './remote.js?v=0.21.10';
import packs from './packs.js?v=0.21.10';

export const BOOKS = [page, devices, town, lessons, coach, pieces, talk, shells, remote, packs];
learn(...BOOKS); hearWith(understand); drawInEnglish(); watchPage(globalThis.document);

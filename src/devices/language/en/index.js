// English is on: src/index.html asks for this file before app.js, and only then. Every book of words is learned, then the page is watched.
import { drawInEnglish, learn, watchPage } from '../index.js?v=0.20.124';
import page from './page.js?v=0.20.124';
import devices from './devices.js?v=0.20.124';
import town from './town.js?v=0.20.124';
import lessons from './lessons.js?v=0.20.124';
import coach from './coach.js?v=0.20.124';

export const BOOKS = [page, devices, town, lessons, coach];
learn(...BOOKS); drawInEnglish(); watchPage(globalThis.document);

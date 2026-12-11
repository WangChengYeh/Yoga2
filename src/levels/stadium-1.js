// One level: where it is (venue), what the coach shows first (show; null: none), what she teaches.
// No number and no map position here: both come from the order in chapters.js.
export default Object.freeze({
  id: 'stadium-1', name: '運動場',
  venue: 'arena',
  show: 'athlete',
  lessons: Object.freeze(['star', 'reach']),
});

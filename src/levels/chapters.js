// The order of the levels, the one place to edit it; npm run levels puts a new level at the end (not in a pull request). A chapter is one map (about 5–10 levels);
// numbers, gate places and what opens next all come from this order.
export const CHAPTERS = Object.freeze([
  Object.freeze({ id: 'c1', name: '第一章', levels: Object.freeze(['hall-1', 'house-1', 'beach-1', 'stadium-1', 'gym-1', 'street-1', 'ring-1', 'cosplay', 'robots', 'tower', 'ocean', 'company', 'pets', 'philosophy', 'nightclub']) }),
]);

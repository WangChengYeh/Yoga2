// The noise the skies, the sea and the water are drawn with (GLSL): h, a number 0…1 for a whole-number point; n, smooth
// between them. One copy for every shader (it was written three times). h is made with whole numbers: the usual
// fract(sin(…) * 43758.5453) comes out different for the same point on a phone's graphics chip (OnePlus, Adreno 830: at 40 %
// of the squares' edges), and the clouds were cut by straight lines (issue 2125).
export const NOISE = 'float h(vec2 p){ uvec2 q = uvec2(ivec2(floor(p + .5))) * uvec2(1597334677u, 3812015801u); uint x = q.x ^ q.y; x = (x ^ (x >> 15)) * 2246822519u; x ^= x >> 13; x *= 3266489917u; return float((x ^ (x >> 16)) >> 8) / 16777216.; } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }';

"""The gym show's soundtrack (src/shows/workout.js, issue 218: every show has sound). Synthesized here,
no recorded music or voice: a 128 BPM workout beat (kick, clap, hats, a pulsing bass and a short synth
riff), the gym's murmur, a coach's whistle at each exercise change (workout.js PARTS), and the
music drops out for the last part, the cool-down to yoga.
python3 scripts/show-audio-workout.py OUT.wav   (then scripts/check-shows.mjs --fix levels it)"""
import sys
import numpy as np
from scipy.signal import butter, lfilter

SR, SECONDS = 44100, 30
N = SR * SECONDS
rng = np.random.default_rng(11)
PARTS = [0, 8.5, 15.5, 22.5, 27.75]          # workout.js PARTS[].from


def t_(n): return np.arange(n) / SR
def note(m): return 440.0 * 2 ** ((m - 69) / 12)
def band(x, lo, hi): b, a = butter(2, [lo / (SR / 2), hi / (SR / 2)], btype='band'); return lfilter(b, a, x)
def low(x, hz): b, a = butter(2, hz / (SR / 2)); return lfilter(b, a, x)
def put(mix, x, at, gain=1.0, pan=0.0):
    i = int(at * SR); n = min(len(x), N - i)
    if n > 0 and i >= 0:
        mix[i:i + n, 0] += x[:n] * gain * (1 - max(0, pan)); mix[i:i + n, 1] += x[:n] * gain * (1 + min(0, pan))
def kick(): n = int(.25 * SR); t = t_(n); return np.sin(2 * np.pi * (50 + 110 * np.exp(-t * 32)) * t) * np.exp(-t * 12)
def clap(): n = int(.18 * SR); return band(rng.standard_normal(n), 900, 5000) * np.exp(-t_(n) * 25) * .8
def hat(): n = int(.05 * SR); return band(rng.standard_normal(n), 6000, 12000) * np.exp(-t_(n) * 70) * .5
def bass(m, dur):
    n = int(dur * SR); t = t_(n); f = note(m); e = np.minimum(1, t / .005) * np.exp(-t * 6)
    return low(np.sign(np.sin(2 * np.pi * f * t)) * .4 + np.sin(2 * np.pi * f * t), 900) * e * .5
def lead(m, dur):   # a bright saw, well above 300 Hz so a phone plays it
    n = int(dur * SR); t = t_(n); f = note(m); x = sum(np.sin(2 * np.pi * f * k * t) / k for k in range(1, 7))
    return low(x, 4000) * np.minimum(1, t / .01) * np.exp(-t * 4) * .25
def whistle(dur=.45):
    n = int(dur * SR); t = t_(n); f = 2900 + 120 * np.sin(2 * np.pi * 28 * t)   # the pea's trill
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, t / .02) * np.minimum(1, (dur - t) / .05) * .5
def clank():        # a plate or the bar
    n = int(.6 * SR); t = t_(n); return sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * d) for f, a, d in ((610, 1, 7), (1530, .5, 10), (2710, .3, 14))) * .35
def murmur(n):
    x = band(rng.standard_normal(n), 250, 1600); slow = low(rng.standard_normal(n), .5); slow = 1 + .5 * slow / (np.abs(slow).max() + 1e-9)
    return x * slow * .05


music = np.zeros((N, 2)); fx = np.zeros((N, 2))
beat = 60 / 128; roots = [45, 45, 41, 43]          # A minor: A A F G, two bars each
riff = [(0, 69), (.75, 72), (1.5, 76), (2.5, 74), (3, 72)]
end = PARTS[-1]                                       # the cool-down has no beat
b = 0
while b * beat < end - .05:
    at = b * beat
    put(music, kick(), at, .55)
    if b % 2 == 1: put(music, clap(), at, .45)
    put(music, hat(), at + beat / 2, .3, pan=.25)
    put(music, bass(roots[b // 8 % 4], beat * .45), at + beat / 2, .35)
    if b % 8 == 0 and b // 8 % 2 == 1:
        for o, m in riff: put(music, lead(m, beat * .7), at + o * beat, .5, pan=-.2)
    b += 1
fade = np.ones(N); i0, i1 = int((end - 1.2) * SR), int(end * SR); fade[i0:i1] = np.linspace(1, 0, i1 - i0); fade[i1:] = 0
music *= fade[:, None]
put(fx, murmur(N), 0, 1.0)
for at in PARTS[1:]: put(fx, whistle(), at - .05, .5)
# The moments of workout.js KEYS: the bar at the top of each pull-up, the kettlebell's whoosh at
# each swing, her feet on the box and back on the floor, the medicine ball hitting the floor.
def thud(size=1.0): n = int(.3 * SR); t = t_(n); return (np.sin(2 * np.pi * (55 + 70 * np.exp(-t * 20)) * t) * np.exp(-t * 14) + .4 * band(rng.standard_normal(n), 200, 2500) * np.exp(-t * 30)) * size
def whoosh(dur=.35): n = int(dur * SR); t = t_(n); return band(rng.standard_normal(n), 500, 3500) * np.sin(np.pi * t / dur) ** 2 * .35
for at in (2.4, 4.0, 5.6, 6.3): put(fx, clank(), at, .3, pan=.3)
for at in (9.3, 10.8, 12.3, 13.8, 15.2): put(fx, whoosh(), at - .2, .5)
for at in (16.8, 20.8): put(fx, thud(.9), at, .5)                     # onto the box
for at in (19.0,): put(fx, thud(.7), at, .4)                           # back down
for at in (23.4, 25.1, 26.8): put(fx, thud(1.4), at, .7)              # the medicine ball
mix = music + fx
mix /= np.abs(mix).max() / .9
import wave
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(mix, -1, 1) * 32767).astype('<i2').tobytes())

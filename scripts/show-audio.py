"""The sound of one Avatar demo for Yoga2, without the recorded voice (docs/PLAY_LEVELS.md 授權):
music and effects from the demo's own make_audio.py (synthesized), cut to its 30 s, as WAV.
The announcer's lines are spoken on the device instead (the show's `says`).
    python3 scripts/show-audio.py <demo dir> <name> <out.wav>"""
import importlib.util, sys, wave
import numpy as np

demo, which, out = sys.argv[1:4]
spec = importlib.util.spec_from_file_location('make_audio', f'{demo}/make_audio.py')
ma = importlib.util.module_from_spec(spec); spec.loader.exec_module(ma)
ma.say = lambda text, voice, rate=None: np.zeros(int(0.05 * ma.SR))   # no macOS `say` recording
x = ma.cut(getattr(ma, which)(), which)
fade = int(0.4 * ma.SR); x[:fade] *= np.linspace(0, 1, fade)[:, None]; x[-fade:] *= np.linspace(1, 0, fade)[:, None]
x = np.tanh(x / (np.percentile(np.abs(x), 99.9) + 1e-9) * 1.1) * 0.85
f = wave.open(out, 'w'); f.setnchannels(2); f.setsampwidth(2); f.setframerate(ma.SR); f.writeframes((x * 32767).astype(np.int16).tobytes()); f.close()
print(out, round(len(x) / ma.SR, 2), 's')

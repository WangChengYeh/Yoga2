from pathlib import Path
import subprocess, json, numpy as np
from scipy.io.wavfile import write

d = Path(__file__).resolve().parent
rate = 22050
track = [np.zeros(round(0.45 * rate), dtype="<i2")]
timeline = []
for i, (text, pause) in enumerate(
    [
        ("大家好！", 0.26),
        ("我是露娜。", 0.45),
        ("跟我一起，", 0.18),
        ("放鬆肩膀。", 0.46),
        ("慢慢吸氣，", 0.88),
        ("再輕輕吐氣。", 0.57),
        ("很好！", 0.72),
    ]
):
    path = d / f"line{i}.aiff"
    subprocess.run(["say", "-v", "Meijia", "-r", "157", "-o", path, text], check=True)
    x = np.frombuffer(
        subprocess.check_output(
            [
                "ffmpeg",
                "-loglevel",
                "error",
                "-i",
                path,
                "-ar",
                str(rate),
                "-ac",
                "1",
                "-f",
                "s16le",
                "-",
            ]
        ),
        dtype="<i2",
    )
    voice = np.flatnonzero(abs(x.astype(float)) > 140)
    x = x[max(0, voice[0] - 220) : voice[-1] + 440]
    a = sum(map(len, track)) / rate
    timeline.append(dict(start=a, end=a + len(x) / rate, text=text))
    track.extend([x, np.zeros(round(pause * rate), dtype="<i2")])
track = np.concatenate(track)
write(d / "voice.wav", rate, track)
print(timeline)
(d / "timeline.json").write_text(
    json.dumps(
        dict(lines=timeline, seconds=len(track) / rate), ensure_ascii=False, indent=2
    )
)

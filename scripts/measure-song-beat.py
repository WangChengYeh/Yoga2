#!/usr/bin/env python3
"""Measure exact BPM, beat-0 phase (seconds), and duration of any local audio file via ffmpeg + onset autocorrelation.

Usage:
  python3 scripts/measure-song-beat.py path/to/song.mp3 [--min-bpm 90] [--max-bpm 150] [--json]
"""
import argparse
import json
import subprocess
import sys
import numpy as np


def measure_beat(audio_path: str, min_bpm: float = 90.0, max_bpm: float = 150.0) -> dict:
    sr = 22050
    hop = 256
    raw = subprocess.check_output(
        ["ffmpeg", "-v", "error", "-i", audio_path, "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"]
    )
    y = np.frombuffer(raw, dtype=np.float32)
    if len(y) < sr:
        raise ValueError("Audio too short to measure BPM.")
    frames = y[: len(y) // hop * hop].reshape(-1, hop)
    rms = np.sqrt(np.mean(frames ** 2, axis=1))
    onset = np.maximum(0.0, np.diff(rms, prepend=rms[0]))
    fps = sr / hop

    centered = onset - onset.mean()
    ac = np.correlate(centered, centered, mode="full")[len(onset) - 1 :]
    lo = max(1, int(fps * 60.0 / max_bpm))
    hi = min(len(ac) - 1, int(fps * 60.0 / min_bpm))
    best_lag = lo + int(np.argmax(ac[lo:hi]))
    coarse_bpm = 60.0 * fps / best_lag

    best_bpm, best_score, best_phase = coarse_bpm, -1.0, 0.0
    for cand_bpm in np.linspace(coarse_bpm - 1.5, coarse_bpm + 1.5, 301):
        period = (60.0 / cand_bpm) * fps
        idx = np.arange(0.0, len(onset), period)
        for ph in np.linspace(0.0, period, 24, endpoint=False):
            pts = np.round(idx + ph).astype(int)
            pts = pts[pts < len(onset)]
            if len(pts) == 0:
                continue
            score = float(onset[pts].mean())
            if score > best_score:
                best_score = score
                best_bpm = float(cand_bpm)
                best_phase = float(ph / fps)

    return {
        "bpm": round(best_bpm, 2),
        "phase": round(best_phase, 3),
        "beatSeconds": round(60.0 / best_bpm, 6),
        "duration": round(len(y) / sr, 3),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Measure exact BPM and beat-0 phase of an audio file.")
    parser.add_argument("audio", help="Path to local audio file (MP3/WAV/M4A)")
    parser.add_argument("--min-bpm", type=float, default=90.0)
    parser.add_argument("--max-bpm", type=float, default=150.0)
    parser.add_argument("--json", action="store_true", help="Output JSON")
    args = parser.parse_args()

    result = measure_beat(args.audio, args.min_bpm, args.max_bpm)
    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        print(
            f"BPM: {result['bpm']:.2f} | beat-0 phase: {result['phase']:.3f}s | "
            f"beat: {result['beatSeconds']:.4f}s | duration: {result['duration']:.2f}s"
        )


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"error: {exc}", file=sys.stderr)
        sys.exit(1)

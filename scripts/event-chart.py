#!/usr/bin/env python3
"""Event chart for an issue (the person, 2026-12-13: 「每個issue 可以有event 事件圖？」).

Reads a debug bundle (the ZIP from 下載除錯包 / 精簡日誌 / 回報問題, or its unpacked folder) and
draws what happened, in time order, as one tall picture (phones are held upright): every failure,
the page loads that were killed, the AI's stages, voice and sound, the person's controls, the course
and the play timeline. Repeats in a row fold into one line (×N); a gap over 30 s is shown as a break.

  python3 scripts/event-chart.py <bundle.zip|folder> -o chart.png [--last 90] [--title 'issue 251']
"""
import argparse, json, os, sys, zipfile
from datetime import datetime, timedelta, timezone

# Times in Taiwan time (the person, 2026-12-13: 「時間要用Taiwan 時間」).
TAIWAN = timezone(timedelta(hours=8), '台灣')
from PIL import Image, ImageDraw, ImageFont

LANES = {  # source → (label, colour)
    'failure': ('失敗', (196, 43, 28)),
    'killed': ('被關掉', (196, 43, 28)),
    'ai': ('AI', (111, 66, 193)),
    'voice': ('語音', (31, 111, 178)),
    'control': ('人按的', (24, 128, 56)),
    'course': ('課程', (110, 120, 60)),
    'play': ('小鎮', (204, 110, 20)),
    'page': ('頁面', (110, 110, 110)),
}
VOICE_TYPES = {'voice', 'speech', 'audio', 'microphone', 'sound'}
CONTROL_TYPES = {'control', 'click', 'tap', 'toggle'}


def read_bundle(path):
    def get(name):
        try:
            if os.path.isdir(path):
                with open(os.path.join(path, name), encoding='utf-8') as f:
                    return json.load(f)
            with zipfile.ZipFile(path) as z:
                return json.loads(z.read(name))
        except (KeyError, FileNotFoundError, json.JSONDecodeError, zipfile.BadZipFile):
            return None
    return get('diagnostics.json')


def when(value):
    try:
        return datetime.fromisoformat(str(value).replace('Z', '+00:00'))
    except ValueError:
        return None


def short(text, n=46):
    text = ' '.join(str(text).split())
    return text if len(text) <= n else text[:n - 1] + '…'


def events(d):
    out = []
    def add(at, lane, label, detail='', keep=False):
        t = when(at)
        if t:
            out.append({'t': t, 'lane': lane, 'label': short(label), 'detail': short(detail, 64), 'keep': keep or lane in ('failure', 'killed')})
    for f in (d.get('failures') or {}).get('failures', []):
        err = f.get('error') or {}
        lane = 'killed' if f.get('code') == 'INTERRUPTED' else 'failure'
        add(f.get('at'), lane, f"{f.get('module')} {f.get('code')}" + (f" · {f['stage']}" if f.get('stage') else ''), err.get('message', ''))
        ctx = f.get('context') or {}
        if lane == 'killed' and ctx.get('at'):  # the last step before the kill
            store = ctx.get('modelStore') or {}
            add(ctx['at'], 'ai', f"最後一步：{ctx.get('stage')}" + (f" · {ctx['step']}" if ctx.get('step') else ''),
                (f"模型 {store.get('cache', '')} {round((store.get('bytes') or store.get('received') or 0) / 1e6)} MB" if store else '')
                + (f"；引擎讀了 {round(ctx['engineRead']['read'] / 1e6)}/{round(ctx['engineRead']['total'] / 1e6)} MB（{round(ctx['engineRead']['ms'] / 1000)} 秒）" if isinstance(ctx.get('engineRead'), dict) else ''), keep=True)
    for m, step in ((d.get('failures') or {}).get('inflight') or {}).items():
        add(step.get('at'), 'killed', f'{m} 進行中（沒有結束）', f"stage {step.get('stage')}")
    ai = (d.get('voice') or {}).get('localAIDiagnostics') or {}
    for e in ai.get('events') or []:
        add(e.get('at'), 'ai', f"AI {e.get('stage')}")
    runtime = d.get('runtime') or {}
    for e in (runtime.get('previous') or {}).get('events') or []:
        typ = e.get('type', '')
        if typ == 'ai':
            continue
        add(e.get('at'), 'voice' if typ in VOICE_TYPES else 'page', f"（上一次開頁）{typ} {e.get('phase') or e.get('code') or ''}")
    for e in (d.get('activity') or {}).get('events') or []:
        typ = e.get('type', '')
        if typ == 'ai':  # the AI lane already has its stages
            continue
        if typ == 'course-phase':
            add(e.get('at'), 'course', f"{e.get('lesson', '')} {e.get('phase', '')}")
        elif typ in VOICE_TYPES:
            add(e.get('at'), 'voice', f"{typ} {e.get('phase', '')}", '' if e.get('code') in (None, 'none') else e.get('code'))
        elif typ in CONTROL_TYPES or e.get('control') or e.get('target'):
            add(e.get('at'), 'control', f"按 {e.get('control') or e.get('target') or typ}", e.get('value', ''))
        else:
            add(e.get('at'), 'page', f"{typ} {e.get('phase') or ''}", '' if e.get('code') in (None, 'none') else e.get('code'))
    for e in ((d.get('play') or {}).get('timeline') or []):
        add(e.get('time') or e.get('at'), 'play', e.get('event', ''), ' '.join(f'{k}={v}' for k, v in e.items() if k not in ('at', 'time', 'event', 't') and v not in (None, False))[:64])
    out.sort(key=lambda e: e['t'])
    folded = []  # repeats in a row → ×N; the same event from two sources → once
    for e in out:
        last = folded[-1] if folded else None
        if last and last['lane'] == e['lane'] and last['label'] == e['label']:
            last['n'] += 1; last['end'] = e['t']; continue
        if last and last['label'].endswith(e['label']) and abs((e['t'] - last['t']).total_seconds()) < .05:
            continue
        folded.append({**e, 'n': 1, 'end': e['t']})
    return folded


def font(size):
    for p in ('/System/Library/Fonts/PingFang.ttc', '/System/Library/Fonts/STHeiti Medium.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'):
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def draw(rows, title, out):
    W, ROW, TOP = 750, 54, 120
    gaps = sum(1 for a, b in zip(rows, rows[1:]) if (b['t'] - a['end']).total_seconds() > 30)
    H = TOP + ROW * len(rows) + 34 * gaps + 90
    img = Image.new('RGB', (W, H), 'white'); g = ImageDraw.Draw(img)
    big, mid, small = font(30), font(22), font(17)
    g.text((24, 20), title, fill=(30, 30, 30), font=big)
    x = 24
    for key, (name, colour) in LANES.items():  # legend
        g.rounded_rectangle((x, 72, x + 16, 88), 4, fill=colour); g.text((x + 22, 68), name, fill=(70, 70, 70), font=small)
        x += 30 + g.textlength(name, font=small) + 12
    y, axis, prev = TOP, 150, None
    g.line((axis, TOP - 6, axis, H - 70), fill=(220, 220, 220), width=3)
    for r in rows:
        if prev and (r['t'] - prev['end']).total_seconds() > 30:
            secs = int((r['t'] - prev['end']).total_seconds())
            g.text((axis + 18, y + 4), f'⋯ 過了 {secs // 60} 分 {secs % 60} 秒 ⋯', fill=(150, 150, 150), font=small); y += 34
        name, colour = LANES[r['lane']]
        g.text((20, y + 8), r['t'].astimezone(TAIWAN).strftime('%H:%M:%S'), fill=(90, 90, 90), font=mid)
        rad = 9 if r['lane'] in ('failure', 'killed') else 7
        g.ellipse((axis - rad, y + 20 - rad, axis + rad, y + 20 + rad), fill=colour)
        label = r['label'] + (f"  ×{r['n']}" if r['n'] > 1 else '')
        g.text((axis + 20, y + 2), label, fill=colour if r['lane'] in ('failure', 'killed') else (35, 35, 35), font=mid)
        if r['detail']:
            g.text((axis + 20, y + 26), r['detail'], fill=(120, 120, 120), font=small)
        y += ROW; prev = r
    g.text((20, H - 50), '時間是台灣時間（UTC+8）。由 scripts/event-chart.py 從除錯包畫出。', fill=(140, 140, 140), font=small)
    img.save(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('bundle'); ap.add_argument('-o', '--out', default='event-chart.png')
    ap.add_argument('--last', type=int, default=90, help='newest N lines (always keeps every failure)')
    ap.add_argument('--title', default='')
    a = ap.parse_args()
    d = read_bundle(a.bundle)
    if not d:
        sys.exit(f'no diagnostics.json in {a.bundle}')
    rows = events(d)
    if len(rows) > a.last:
        keep = set(range(len(rows) - a.last, len(rows))) | {i for i, r in enumerate(rows) if r['keep']}
        rows = [r for i, r in enumerate(rows) if i in keep]
    title = a.title or f"事件圖 · v{d.get('version', '?')} · {len(rows)} 件"
    draw(rows, title, a.out)
    print(f'{a.out}: {len(rows)} events')


if __name__ == '__main__':
    main()

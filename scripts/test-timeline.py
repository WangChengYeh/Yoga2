#!/usr/bin/env python3
"""Event chart of one test run on the Android tester (the person, issue 338, 2026-12-13: 「Event 圖要做出來，
check 時間是不是符合預期」).

Reads a run folder of scripts/android-tester.mjs (result.json with a time on each check, samples.json,
logcat.txt) and draws one tall picture (phones are held upright), in Taiwan time: each step of the test
as a bar as long as it took, green when it passed in time, orange when it took longer than its budget
(scripts/test-budgets.json), red when it failed; the phone killing or crashing things (logcat) where it
happened; memory and temperature beside each step. Also writes timing.json: every step's seconds and
budget, and the steps over budget.

  python3 scripts/test-timeline.py <run folder> [-o timeline.png]
"""
import argparse, json, os, re
from datetime import datetime, timedelta, timezone
from PIL import Image, ImageDraw, ImageFont

TAIWAN = timezone(timedelta(hours=8))
HERE = os.path.dirname(os.path.abspath(__file__))


def when(value):
    try:
        return datetime.fromisoformat(str(value).replace('Z', '+00:00'))
    except (TypeError, ValueError):
        return None


def font(size):
    for path in ['/System/Library/Fonts/PingFang.ttc', '/System/Library/Fonts/STHeiti Medium.ttc', '/Library/Fonts/Arial Unicode.ttf']:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                pass
    return ImageFont.load_default()


def budget_for(name, budgets):
    for rule in budgets['steps']:
        if re.search(rule['match'], name):
            limit = rule['max']
            if isinstance(limit, str):
                show = re.search(r'\((?:show )?(\d+(?:\.\d+)?) s\)', name)
                limit = eval(limit.replace('{show}', show.group(1) if show else '30'), {}, {})  # "{show}+15": numbers only
            return float(limit), rule.get('why', '')
    return None, ''


def logcat_marks(path, year, start, end):
    marks = []
    if not os.path.exists(path):
        return marks
    for line in open(path, encoding='utf-8', errors='replace'):
        kind = ('系統清記憶體' if re.search(r'lowmemorykiller|lmkd', line) and re.search(r'[Kk]ill', line) else
                '程序結束' if re.search(r'Death received|has died', line) and re.search(r'chrom|yoga2', line) else
                '當掉' if re.search(r'FATAL|SIGSEGV|Renderer process (crashed|was killed)', line, re.I) and re.search(r'chrom|yoga2|webview', line, re.I) else None)
        if not kind:
            continue
        m = re.match(r'(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)\.(\d+)', line)
        if not m:
            continue
        local = datetime(year, int(m[1]), int(m[2]), int(m[3]), int(m[4]), int(m[5]), tzinfo=TAIWAN)
        t = local.astimezone(timezone.utc)
        if start - timedelta(seconds=5) <= t <= end + timedelta(seconds=5):
            if marks and marks[-1]['kind'] == kind and (t - marks[-1]['t']).total_seconds() < 10:
                marks[-1]['n'] += 1
            else:
                marks.append({'t': t, 'kind': kind, 'n': 1, 'line': line.strip()[:120]})
    return marks


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('run')
    ap.add_argument('-o', '--out')
    a = ap.parse_args()
    result = json.load(open(os.path.join(a.run, 'result.json'), encoding='utf-8'))
    budgets = json.load(open(os.path.join(HERE, 'test-budgets.json'), encoding='utf-8'))
    samples = json.load(open(os.path.join(a.run, 'samples.json'))) if os.path.exists(os.path.join(a.run, 'samples.json')) else []
    start = when(result.get('startedAt')) or when(result['checks'][0].get('at'))
    end = when(result.get('endedAt')) or when(result['checks'][-1].get('at'))
    steps, prev = [], start
    for c in result['checks']:
        t = when(c.get('at'))
        if not t:
            continue
        secs = max(0.0, (t - prev).total_seconds())
        limit, why = budget_for(c['name'], budgets)
        s = round((t - start).total_seconds())
        near = min(samples, key=lambda x: abs(x['s'] - s)) if samples else {}
        steps.append({'name': c['name'], 'ok': c['ok'], 'at': t, 'secs': round(secs, 1), 'budget': limit, 'why': why,
                      'over': bool(limit is not None and secs > limit), 'pssMB': near.get('pssMB'), 'tempC': near.get('tempC')})
        prev = t
    marks = logcat_marks(os.path.join(a.run, 'logcat.txt'), start.astimezone(TAIWAN).year, start, end)
    total = (end - start).total_seconds()
    over = [s for s in steps if s['over']]
    timing = {'version': result.get('version'), 'totalS': round(total), 'runBudgetS': budgets['run'], 'runOver': total > budgets['run'],
              'over': [{'name': s['name'], 'secs': s['secs'], 'budget': s['budget'], 'why': s['why']} for s in over],
              'steps': [{k: (v.isoformat() if isinstance(v, datetime) else v) for k, v in s.items()} for s in steps],
              'logcat': [{'at': m['t'].isoformat(), 'kind': m['kind'], 'n': m['n']} for m in marks]}
    json.dump(timing, open(os.path.join(a.run, 'timing.json'), 'w'), ensure_ascii=False, indent=2)

    # Rows in time order: the steps and the phone's marks.
    rows = [('step', s['at'], s) for s in steps] + [('mark', m['t'], m) for m in marks]
    rows.sort(key=lambda r: r[1])
    W, ROW, TOP = 1080, 46, 230
    img = Image.new('RGB', (W, TOP + ROW * len(rows) + 60), 'white')
    d = ImageDraw.Draw(img)
    f_big, f, f_small = font(32), font(26), font(20)
    tw = lambda t: t.astimezone(TAIWAN).strftime('%H:%M:%S')
    d.text((30, 24), f"Android 測試 v{result.get('version')} · {start.astimezone(TAIWAN):%m-%d} {tw(start)}–{tw(end)} 台灣時間", fill='black', font=f_big)
    d.text((30, 84), f"總共 {round(total / 60, 1)} 分（預期 {round(budgets['run'] / 60)} 分內）· 通過 {sum(s['ok'] for s in steps)} · 失敗 {sum(not s['ok'] for s in steps)} · 超過預期時間 {len(over)}",
           fill=(196, 43, 28) if over or total > budgets['run'] else (24, 128, 56), font=f)
    if samples:
        d.text((30, 126), f"記憶體峰值 {max(x['pssMB'] for x in samples)} MB · 最高溫度 {max(x['tempC'] for x in samples)}°C · 手機事件 {len(marks)}", fill=(80, 80, 80), font=f)
    d.text((30, 176), '時間       花了（預期）                      步驟                                   記憶體/溫度', fill=(120, 120, 120), font=f_small)
    scale = 260 / max([s['budget'] or 60 for s in steps] + [s['secs'] for s in steps] + [1])
    y = TOP
    for kind, t, r in rows:
        if kind == 'mark':
            d.rectangle((0, y + 4, W, y + ROW - 4), fill=(253, 236, 234))
            d.text((30, y + 8), tw(t), fill=(196, 43, 28), font=f_small)
            d.text((150, y + 6), f"⚠ 手機：{r['kind']}{' ×' + str(r['n']) if r['n'] > 1 else ''}", fill=(196, 43, 28), font=f)
        else:
            colour = (196, 43, 28) if not r['ok'] else (230, 140, 20) if r['over'] else (40, 150, 70)
            d.text((30, y + 10), tw(t), fill=(90, 90, 90), font=f_small)
            x0 = 150
            if r['budget']:
                d.rectangle((x0, y + 12, x0 + r['budget'] * scale, y + ROW - 12), outline=(190, 190, 190))
            d.rectangle((x0, y + 12, x0 + max(2, r['secs'] * scale), y + ROW - 12), fill=colour)
            d.text((x0 + 268, y + 10), f"{r['secs']:g}s" + (f"/{r['budget']:g}" if r['budget'] else ''), fill=colour, font=f_small)
            name = r['name'] if len(r['name']) <= 30 else r['name'][:29] + '…'
            d.text((520, y + 8), name, fill='black' if r['ok'] else colour, font=f_small)
            if r['pssMB'] is not None:
                d.text((930, y + 10), f"{r['pssMB']}M {r['tempC']:g}°", fill=(120, 120, 120), font=f_small)
        y += ROW
    out = a.out or os.path.join(a.run, 'timeline.png')
    img.save(out)
    print(out)


if __name__ == '__main__':
    main()

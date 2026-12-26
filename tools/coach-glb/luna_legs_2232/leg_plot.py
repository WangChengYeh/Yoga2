"""Build the three #2232 comparison plates. Called from leg_profile.py."""
from functools import lru_cache

import numpy as np
from PIL import Image, ImageDraw, ImageFont

PAPER = '#f8f8f5'
INK = '#162d37'
MUTED = '#506770'
REF = '#bf4119'
OLD = '#39568d'
NEW = '#007562'
RULE = '#c3d2cf'


@lru_cache(maxsize=None)
def font(size, bold):
    weight = 'Bold' if bold else 'Regular'
    return ImageFont.truetype(f'NotoSansCJK-{weight}.ttc', size, index=3)


def draw(view, Y, photo, scale, floor, curves, record, dest):
    angle = {'front': '正面', 'side': '側面', 'back': '背面'}[view]
    page = Image.new('RGB', (2304, 1600), PAPER)
    g = ImageDraw.Draw(page)

    def text(x, y, s, size=31, color=INK, bold=False, align='lm'):
        g.text((x, y), s, font=font(size, bold), fill=color, anchor=align)

    def rule(y):
        g.line((60, y, 2244, y), fill=RULE, width=2)

    def line(x, y, hue, dashed=False, pen=5):
        points = list(zip(x.round().astype(int).tolist(), y.round().astype(int).tolist()))
        parts = (points[j:j+10] for j in range(0, len(points), 16)) if dashed else [points]
        for section in parts:
            g.line(section, fill=hue, width=pen, joint='curve')

    text(60, 71, f'Luna Mei   /   {angle}   腿部輪廓', 56, bold=True)
    text(2244, 68, 'Yoga2   #2232', 36, MUTED, align='rm')
    rule(128)
    # Reuse the same AI crop on both sides. No local warping of the image.
    left, top = 60, 216
    zoom, w, h = 1.4, 624, 1044
    cx = curves[0][:, (Y >= 125) & (Y <= 150)].mean()
    x0, y0 = cx - w / (2 * zoom), 725
    photo = Image.fromarray(photo).transform((w, h), Image.Transform.AFFINE,
        (scale / zoom, 0, x0 * scale + .5, 0, scale / zoom, floor + .5 - y0 * scale),
        Image.Resampling.BICUBIC, fillcolor=tuple(np.median(photo[0], axis=0).astype(int)))
    rows = top + zoom * (y0 - Y)
    for data, name, color in zip(curves[1:], ('修改前', '修改後'), (OLD, NEW)):
        page.paste(photo, (left, top))
        text(left, 171, name, 39, color, True)
        text(left + w, 171, 'AI 參照圖上疊模型輪廓', 28, MUTED, align='rm')
        for edge in data:
            line(left + (edge - x0) * zoom, rows, color, pen=5)
        for edge in curves[0]:
            line(left + (edge - x0) * zoom, rows, REF, True, pen=4)
        left += w + 28

    text(1410, 171, '前後投影厚度' if view == 'side' else '單腿投影寬度', 39, bold=True)
    text(2244, 171, '毫米', 29, MUTED, align='rm')
    chart_left, chart_right = 1520, 2220

    def x_axis(value):
        return chart_left + (value - 40) * (chart_right - chart_left) / 160

    text(1410, 235, '離地', 25, MUTED)
    for mm in range(40, 201, 40):
        x = x_axis(mm)
        g.line((x, rows[0], x, rows[-1]), fill=RULE, width=2)
        text(x, 235, str(mm), 28, MUTED, align='mm')
    for mm in range(100, 676, 50):
        y = top + zoom * (y0 - mm)
        g.line((chart_left, y, chart_right, y), fill=RULE, width=2 if mm % 100 == 0 else 1)
        if mm % 100 == 0:
            text(chart_left - 28, y, str(mm), 28, MUTED, align='rm')
    for index, color in ((1, OLD), (2, NEW), (0, REF)):
        edges = curves[index]
        profile = (edges[1::2] - edges[::2]).mean(axis=0)
        line(x_axis(profile), rows, color, index == 0, 5)
    for x, name, color in zip((1410, 1700, 1980), ('AI 參照', '修改前', '修改後'), (REF, OLD, NEW)):
        for a, b in ([(0, 17), (26, 43), (52, 69)] if color == REF else [(0, 69)]):
            g.line((x+a, 1136, x+b, 1136), fill=color, width=5)
        text(x+84, 1136, name, 30, color, True)
    for key, label, y in [('width_mae_mm', '平均寬度誤差', 1194), ('edge_mae_mm', '平均輪廓水平距離', 1249)]:
        text(1410, y, label, 32, bold=True)
        for x, tag, color in ((1970, 'before', OLD), (2244, 'after', NEW)):
            text(x, y, f"{record[tag][key]['overall']:.2f} mm", 34, color, True, 'rm')
        text(2035, y, '→', 32, MUTED, align='mm')

    rule(1294)
    for k, (label, field, metric) in enumerate([
        ('大腿寬度（高 600）', 'width_mm', 600), ('膝下最窄處', 'pinch_mm', 'width'),
        ('小腿最寬處', 'peak_mm', 'width'), ('小腿最寬處離地高度', 'peak_mm', 'height'),
        ('下段寬度（高 200）', 'width_mm', 200)
    ]):
        x = 60 + 438 * k
        text(x, 1344, label, 30, INK, True)
        for j, (tag, color) in enumerate(zip(('reference', 'before', 'after'), (REF, OLD, NEW))):
            value = record[tag][field][metric]
            text(x + 136*j, 1409, f'{value:.1f}' if metric != 'height' else str(value), 38, color, True)
    rule(1461)
    text(60, 1501, 'AI 圖依頭頂到足底等比縮放。兩版模型共用修改前的對位，保留原本站距。寬度誤差和輪廓水平距離取離地 140 至 650 毫米的平均值。', 29, MUTED)
    note = ('側面模型左右翻轉以配合 AI 圖，寬度量測雙腿重疊後的前後厚度。' if view == 'side'
            else '正面與背面的寬度曲線取雙腿平均。模型與 AI 圖的腳距不同，會影響輪廓水平距離。')
    text(60, 1550, note + ' 數字為平面投影估值。', 29, MUTED)
    page.save(dest, quality=94, subsampling=0)

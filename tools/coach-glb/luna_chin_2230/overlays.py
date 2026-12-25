"""Comparison plates for measure.py. Uses Noto Sans CJK TC regular and bold."""
from functools import lru_cache

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

PAPER = '#f8f8f5'
INK = '#162d37'
MUTED = '#506770'
REF = '#c64421'
BASE = '#39568d'
CURRENT = '#007562'
RULE = '#c3d2cf'
LABELS = {
    'entire arc': '微笑全頭輪廓',
    'top': '髮頂與髮髻', 'upper sides': '兩側髮頂', 'temples': '太陽穴兩側',
    'ears': '耳側輪廓', 'jaw sides': '下顎兩側', 'neck': '兩側頸部',
    'bun': '髮髻', 'crown': '頭頂', 'forehead': '前額與瀏海',
    'nose': '鼻部', 'cheek': '眼側與臉頰', 'lower cheek': '下臉頰', 'lips': '唇部',
    'mouth to chin': '嘴到下巴', 'chin to neck': '下巴到頸部', 'front neck': '頸部前緣',
    'nape': '後頸', 'back of head': '後腦',
}


@lru_cache(maxsize=None)
def font(size, bold=False):
    weight = 'Bold' if bold else 'Regular'
    return ImageFont.truetype(f'NotoSansCJK-{weight}.ttc', size, index=3)


def draw(view, reference, M, before, after, ai, base, current, report, out):
    """Same scale and placement for all three panels; no local face warping."""
    angle = {'front': '正面', 'deg45': '45°', 'side': '側面'}[view]
    frame = np.array([-48., 210.]) if view == 'front' else np.array([-123., 244.])
    scale = .8
    width, height = 800, 760
    page = Image.new('RGB', (2592, 1500), PAPER)
    g = ImageDraw.Draw(page)

    def text(x, y, s, size=31, color=INK, bold=False, align='lm'):
        g.text((x, y), s, font=font(size, bold), fill=color, anchor=align)

    def rule(y):
        g.line((60, y, 2532, y), fill=RULE, width=2)

    text(60, 69, f'Luna Mei   /   {angle}   微笑全頭輪廓', 54, bold=True)
    text(2532, 67, 'Yoga2   #2230', 33, MUTED, align='rm')
    rule(122)
    panels = [(reference, M, None, REF, 'AI 參照圖', '紅色虛線'),
              (before, None, base, BASE, '修改前', '藍色實線'),
              (after, None, current, CURRENT, '修改後', '綠色實線')]
    for i, (im, matrix, outline, hue, title, key) in enumerate(panels):
        left, top = 60 + i * 836, 208
        text(left, 163, title, 37, hue, True)
        text(left + width, 163, key, 30, hue, align='rm')
        if matrix is None:
            matrix = np.array([[1., 0., -150.], [0., 1., -200.]])
        mapping = matrix.copy()
        mapping[:, 2] -= frame
        panel = cv2.warpAffine(im, mapping * scale, (width, height),
                               flags=cv2.INTER_CUBIC, borderValue=np.median(im[0], axis=0).tolist())
        page.paste(Image.fromarray(panel[:, :, ::-1]), (left, top))

        def line(path, color, dashed=False):
            xy = (path - frame) * scale + (left, top)
            # Contours are sampled every 0.5 render pixel.
            pieces = [xy[j:j+25] for j in range(0, len(xy), 41)] if dashed else [xy]
            for piece in pieces:
                g.line([tuple(x) for x in piece], fill=color, width=4, joint='curve')

        if outline is not None:
            line(outline, hue)
        line(ai, REF, True)
    rule(992)
    text(60, 1046, '輪廓平均距離', 38, bold=True)
    text(2532, 1046, '毫米   /   修改前  →  修改後', 30, MUTED, align='rm')
    for i, key in enumerate(k for k in LABELS if k in report['before_mm']):
        x, y = 60 + 414 * (i % 6), 1111 + 123 * (i // 6)
        text(x, y, LABELS[key], 30, INK, True)
        a, b = (report[t][key]['mean'] for t in ('before_mm', 'after_mm'))
        text(x, y + 52, f'{a:.2f}', 37, BASE)
        text(x + 132, y + 49, '→', 31, MUTED)
        text(x + 196, y + 52, f'{b:.2f}', 37, CURRENT, bold=True)
    rule(1348)
    first = '正面 AI 以眼、鼻位置等比例對齊。' if view == 'front' else 'AI 圖水平翻轉後，以眼、鼻位置等比例對齊。'
    text(60, 1392, first + '兩版共用修改前的定位，每 3 個渲染像素為 1 毫米。', 30, MUTED)
    start = '從左頸沿外框經頭頂到右頸，' if view == 'front' else '從前頸經下巴、頭頂到後頸，'
    text(60, 1449, start + '沿輪廓等距取樣，計算兩個方向的最近距離再平均。AI 圖視角和表情不同，數字代表投影差距。', 30, MUTED)
    page.save(out / f'outline-{view}.jpg', quality=93, subsampling=0)


FEATURES = {
    'near eye': '近側眼裂', 'far eye': '遠側眼裂', 'visible eye': '可見眼裂',
    'image left eye': '畫面左眼', 'image right eye': '畫面右眼',
    'nose span': '可見鼻翼', 'ala to tip': '鼻翼到鼻尖', 'smile': '兩側嘴角',
    'visible smile': '嘴角到唇端',
}


def draw_features(view, ref, M, models, smiles, report, samples, out):
    """Display both marker locations, measured spans and displacement."""
    front = view == 'front'
    title = {'front': '正面', 'deg45': '45°', 'side': '側面'}[view]
    page = Image.new('RGB', (2000, 1630), PAPER)
    g = ImageDraw.Draw(page)

    def text(x, y, s, size=30, color=INK, bold=False, align='lm'):
        g.text((x, y), s, font=font(size, bold), fill=color, anchor=align)

    text(58, 56, f'Luna Mei   /   {title}   五官量測', 49, bold=True)
    text(1942, 56, 'Yoga2   #2230', 31, MUTED, align='rm')
    g.line((58, 104, 1942, 104), fill=RULE, width=2)
    aligned = cv2.warpAffine(ref, M, (900, 1200), flags=cv2.INTER_CUBIC,
                             borderMode=cv2.BORDER_REPLICATE)
    eye = [aligned] + [x[200:1400, 150:1050] for x in models]
    smile = [aligned] + [x[200:1400, 150:1050] for x in smiles]
    x0 = {'front': 251, 'deg45': 356, 'side': 389}[view]
    w, scale = 410, 1.5
    for i, (s, hue) in enumerate([('AI 參照圖', REF), ('修改前', BASE), ('修改後', CURRENT)]):
        x = 58 + i * 635
        text(x, 150, s, 36, hue, True)
        y1 = 187
        y2 = y1 + 321 + 9
        for pic, top, yy, h in [(eye[i], y1, 686, 214), (smile[i], y2, 900, 216)]:
            tile = cv2.resize(pic[yy:yy+h, x0:x0+w], None, fx=scale, fy=scale,
                              interpolation=cv2.INTER_CUBIC)
            page.paste(Image.fromarray(tile[:, :, ::-1]), (x, top))
        if samples:
            for j in ([0, i] if i else [0]):
                _, cheeks, jaw = samples[j]
                for curve in [*cheeks, jaw]:
                    line = (curve - [x0, 900]) * scale + (x, y2)
                    if j:
                        g.line([tuple(p) for p in line], fill=hue, width=3)
                    else:
                        for k in range(0, len(line), 11):
                            g.line([tuple(p) for p in line[k:k+6]], fill=REF, width=3)
        for key, feature in report['features'].items():
            lower = 'smile' in key
            points = np.asarray(feature['points_px_ai_before_after'][i])
            xy = (points - [x0, 900 if lower else 686]) * scale + (x, y2 if lower else y1)
            for xx, yy in xy:
                g.ellipse((xx-6, yy-6, xx+6, yy+6), fill=hue, outline='white', width=2)

    y = 895
    g.line((58, y-16, 1942, y-16), fill=RULE, width=2)
    positions = [58, 454, 753, 1052, 1360, 1655]
    headings = ['投影跨度（毫米）', 'AI', '修改前', '修改後', '中點右移', '中點下移']
    for x, s in zip(positions, headings):
        text(x, y+24, s, 30, MUTED, True)
    for name, item in report['features'].items():
        y += 58
        text(58, y+24, FEATURES[name], 31, INK, True)
        values = item['span_mm_ai_before_after']
        for x, val, color in zip(positions[1:4], values, [REF, BASE, CURRENT]):
            text(x, y+24, f'{val:.1f}', 34, color, True)
        for x, val in zip(positions[4:], item['center_offset_mm_before_after_minus_ai'][1]):
            text(x, y+24, f'{val:+.1f}', 34)
    y += 98
    g.line((58, y-16, 1942, y-16), fill=RULE, width=2)
    if samples:
        front_stats = report['frontal_smiles']
        a, b = front_stats['cheek_edges_mean_mm_before_after']
        c, d = front_stats['chin_edge_mean_mm_before_after']
        text(58, y+28, f'笑臉輪廓平均差距    臉頰兩側   {a:.2f} → {b:.2f} 毫米       下巴與頸部交界   {c:.2f} → {d:.2f} 毫米', 32, INK, True)
        y += 63
        text(58, y+24, '紅色虛線為 AI，實線為模型。雙頰取皮膚邊緣，避開髮絲。下巴沿明暗交界描線，陰影會影響結果。', 29, MUTED)
        y += 70
    text(58, y+23, '上排看眼鼻，下排比微笑。圓點是量測端點。中點位移以修改後相對 AI 計算，負數代表往左或往上。', 29, MUTED)
    text(58, y+78, '參考圖的轉頭角度與笑容不同，可見跨度會受遮擋和表情影響。這些距離取自影像投影。', 29, MUTED)
    if any(item['review_tracking'] for item in report['features'].values()):
        text(58, y+130, '部分量測點追蹤信心較低，需對照上圖人工確認。', 28, REF)
        y += 55
    page.crop((0, 0, 2000, y+135)).save(out / f'features-{view}.jpg', quality=93, subsampling=0)

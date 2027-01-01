"""Orthographic rear depth in Luna bind coordinates. Positive depth points back."""
from argparse import ArgumentParser
from pathlib import Path
import json
import numpy as np
from measure import Model, hits

# Looking from -Z. Subject's left (+X in Luna's mesh) appears on screen left.
X = np.arange(240, -241, -1)
Y = np.arange(1410, 579, -1)
CUTS = (('A', 1230), ('B', 1020), ('C', 826))


def rear(tri):
    projected = np.array(tri, dtype=float, copy=True)
    projected[:, :, 0] = X[0] - projected[:, :, 0]
    projected[:, :, 1] = Y[0] - projected[:, :, 1]
    result = np.full(len(X)*len(Y), -np.inf)
    for batch in np.array_split(projected, 32):
        idx, _, z, *_ = hits(batch, len(X), len(Y))
        np.maximum.at(result, idx, -z)
    result[~np.isfinite(result)] = np.nan
    return result.reshape(len(Y), len(X))


def plot(before, current, out, labels):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from matplotlib.font_manager import fontManager
    from matplotlib.colors import LinearSegmentedColormap

    names = {f.name for f in fontManager.ttflist}
    fonts = ['PingFang TC', 'Heiti TC', 'Noto Sans CJK TC', 'Noto Sans CJK SC', 'Arial Unicode MS']
    font = next((f for f in fonts if f in names), None)
    if font:
        plt.rcParams['font.family'] = ['DejaVu Sans', font]
    def tr(zh, en):
        return zh if font else en
    models = [Model(p) for p in (before, current)]
    a, b = [rear(m.tri) for m in models]
    delta = b - a
    out.mkdir(exist_ok=True, parents=True)
    np.savez_compressed(out / 'rear-depth.npz', x=X, y=Y, before=a, current=b, delta=delta)
    data = {'sha256': [m.sha for m in models], 'unit': 'mm', 'sections': {}}
    ink, sub = '#142f39', '#45626b'
    fig = plt.figure(figsize=(13.6, 12.7), facecolor='#f8f8f5')
    def text(x, y, s, size=12, color=ink, **kw):
        fig.text(x, y, s, color=color, fontsize=size, va='center', **kw)
    text(.045,.956,tr('Luna　背面深度圖','Luna   /   Rear depth'),23,weight="semibold")
    text(.954,.956,'BODY LAB     /     WANG C.Y.',11,sub,ha='right',weight="semibold")
    text(.045,.916,tr('正交背視圖　·　同一 T 姿勢　·　每格取樣 1 mm　·　數值越大，表面越靠後',
                         'Rear orthographic view    /    T pose    /    1 mm grid    /    Higher values project farther back'),13,sub)
    cm = LinearSegmentedColormap.from_list('change', ['#255791','#65b0c6','#ecede7','#f6a263','#b13c2e'])
    titles = [*labels, tr('差值　新版 − 原版','Change   /   After − before')]
    for i, values in enumerate((a,b,delta)):
        x0 = .046 + i*.319
        text(x0,.861,titles[i],16,weight="semibold")
        # Match the physical dimensions of both axes, including pixel centres.
        ax = fig.add_axes([x0, .30, .277, .277*len(Y)/len(X)*13.6/12.7])
        ax.set_facecolor('#e4e9e9')
        diff = i == 2
        lo, hi = (-20,20) if diff else (-40,160)
        im = ax.imshow(values, cmap=cm if diff else 'viridis', vmin=lo, vmax=hi,
                       extent=(-240.5,240.5,579.5,1410.5), interpolation='nearest')
        if not diff:
            ax.contour(-X, Y, values, levels=np.arange(-40,171,10), colors='white', linewidths=.48, alpha=.58)
        for letter, h in CUTS:
            ax.axhline(h, color=ink, lw=1.1, ls=(0,(3,4)),alpha=.7)
            ax.text(-225,h,letter,va='center',color='white',fontsize=10,weight="semibold",
                    bbox={'facecolor':ink,'boxstyle':'round,pad=.25','edgecolor':'none'})
        ax.set_xticks([]); ax.set_yticks([])
        ax.spines[:].set_visible(False)
        cb = fig.colorbar(im,cax=fig.add_axes([x0,.265,.277,.013]),orientation='horizontal',
                          extend='both',ticks=np.linspace(lo, hi, 5 if diff else 6))
        cb.outline.set_visible(False)
        cb.ax.tick_params(length=0,labelsize=10,colors=sub,pad=5)
    text(.046,.207,tr('後方深度  /  mm　　　白色等深線每 10 mm 一條','Rear depth  /  mm     ·     White contours at 10 mm'),12,sub)
    text(.684,.207,tr('藍色內收　／　橘色後凸  ·  mm','Blue inward   /   Orange outward  ·  mm'),12,sub)
    text(.046,.164,tr('各高度的最後緣　｜　左右各 130 mm 內取最大值','Farthest point within 130 mm of the centreline'),13,weight="semibold")
    regions=tr(['上背','腰部','臀部'],['Upper back','Waist','Seat'])
    for i, (letter,h) in enumerate(CUTS):
        vals = [float(np.nanmax(v[Y[0]-h,abs(X)<=130])) for v in (a,b)]
        change = vals[1]-vals[0]
        data['sections'][h] = [*vals,change]
        x0=.046+i*.319
        text(x0,.126,f'{letter}   {regions[i]}    /    {h} mm',12,sub)
        text(x0,.094,f'{vals[0]:.1f}  →  {vals[1]:.1f}     ({change:+.1f} mm)',15,weight="semibold")
    text(.046,.044,tr('以模型 Z = 0 平面為基準。差值只計算兩版都可見的表面，色階外的數值以端點色顯示。',
                       'Depth from Z = 0. Delta uses shared pixels only. Colours saturate beyond the scale.'),11,sub)
    fig.savefig(out / 'rear-depth.png', dpi=145)
    plt.close(fig)
    (out / 'rear-depth.json').write_text(json.dumps(data,indent=2)+'\n')
    print(data)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    for key in ('before','current','out'):
        parser.add_argument(key,type=Path)
    parser.add_argument('--labels',nargs=2,default=['A   /   Before','B   /   After'])
    args = parser.parse_args()
    plot(args.before, args.current, args.out, args.labels)

# Luna V6 三視角 AI 設計參考圖

三張都是 1254 × 1254 的 RGB PNG。Luna 平視，穿淺紫色背心，頭髮束成一個高髮髻，戴珍珠耳釘。三張都**沒有笑**，嘴唇自然閉合、不露齒。採柔和棚燈及單色青綠背景，讓膚色、深髮和肩帶都容易辨識。各圖的背景色有小幅差異。

| [正面 · 目標 0°](ai-front.png) | [朝畫面左方 · 目標 45°](ai-45.png) | [朝畫面左方 · 目標 90°](ai-side.png) |
|---|---|---|
| ![正面](ai-front.png) | ![斜面](ai-45.png) | ![側面](ai-side.png) |

## 來源與輸入順序

以 [#2924](https://github.com/WangChengYeh/Yoga2/issues/2924) 採用的 AI 正面設計 [Luna-AI.png](../face-lab/strict/glb/Luna-AI.png) 為起點。取自 main 的 `3239802c3a761124782cc50994ca74f788c6c54f`，原圖 SHA-256 為 `01ff1b35c406ac6f7b3fd0a853f94e78f9f08b9147fd6745d3491d9d75d7fb9b`。

依 [#2929](https://github.com/WangChengYeh/Yoga2/pull/2929) 的[文字說明](../luna_v6_fringe_lashes/README.md) 描述少量分離、漸細的瀏海、乾淨的眉心和內短外長的單排細棕色上睫毛。舊版 [luna_chin_2230](../luna_chin_2230/) 三圖僅供目視參考景別、方向和光線。表情沿用 V6 設計。

按下表順序用 ChatGPT 圖像生成工具（`image_gen`）各自生成。表中列出每次送入的全部影像，順序與下方提示詞一致。未輸入真人照片、GLB 或模型渲染圖。

| 順序 | 成品 | 影像輸入 1 | 影像輸入 2 |
|---|---|---|---|
| 1 | `ai-front.png` | `Luna-AI.png` | 無 |
| 2 | `ai-side.png` | 本組 `ai-front.png` | `Luna-AI.png` |
| 3 | `ai-45.png` | 本組 `ai-side.png` | 本組 `ai-front.png` |

斜面前兩次試畫的遠側臉頰露得較多，最後用兩端視圖重新生成，讓臉、耳朵、後腦和髮髻一起轉。只收錄選定的三張原始 PNG，逐位元組核對與生成輸出相同，沒有修圖、變形或重新編碼。未執行第 8 項 `compare_views.py`，也未依模型比對數字選圖或調圖。舊參考圖、門檻和比對紀錄維持原狀。

## 角度與目視複核

- 正面最接近 V6 原圖。眉弓、眼距、唇峰及下巴的圓收形狀相近。中央仍有幾根瀏海垂到眉間附近，外眼角的睫毛看起來稍濃。
- 斜面看得到遠側眼睛，鼻尖接近遠頰外緣，近側耳朵與髮髻一同轉出。只在 AI 圖上用 MediaPipe Face Landmarker 的臉部轉換矩陣粗估，正面偏轉約 1°、斜面約 42°。另以兩外眼角和兩嘴角的水平間距相對正面的縮短量，按同尺度正交投影取反餘弦，兩者都約 53°。後者受取景比例及遮擋影響。45° 是設計目標，無法從生成圖精確校準。
- 側面只露出單側眼、耳與眉，目視接近 90°。側面髮髻看起來稍飽滿，斜面和側面的額前碎髮也沒有逐根對應。整組看起來是同一人。原設計只有正面，鼻尖、唇部前突、下巴深度和後腦形狀由 AI 推想，後續應保留實際量到的差異。

## 成品 SHA-256

```text
41e14ea683446b5965f54a9d978ee1ae3cdea2a22ca006437f1180b9b8972c4b  ai-front.png
82d05ae77322f342940468e011fa1722f80dbf746b28559512369b39c145118e  ai-45.png
c8a1bc56d3a08646f8486f2f2be7ea85f66a7919720f09996f37fb5b954928a0  ai-side.png
```

## 原始提示詞

### ai-front.png

```text
Produce one square, high-resolution, photorealistic studio character-design portrait of Luna V6, the fictional adult East Asian yoga instructor in the supplied AI concept. This is the straight FRONT plate of a three-view turnaround. Reframe the supplied design to include the entire bun, head, neck, both shoulders and top of the chest. Preserve this precise face like a faithful wider composition of this same portrait. Keep her age, forehead height, softly arched natural brows, eye shape and spacing, warm brown irises, subtle double-lid crease, gentle cheeks, softly tapering oval jaw and softly rounded chin, petite nose and natural pink lip shape, slight asymmetries and fine pore detail. Retain her composed neutral expression at rest, lips lightly touching, relaxed mouth corners, no smile, no teeth. Face, ears, hair bun, gaze, neck and shoulders all squarely forward, yaw 0 degrees, no tilt or roll, camera exactly at eye level. Use a long telephoto studio perspective from far away, almost orthographic.
Keep the same deep espresso-brown hair with warm fine highlights, gathered smoothly into the same single broad, compact, high rear bun visible above her crown, fine loose wisps near the ears and small white pearl studs. Two delicate grooming details: across the middle forehead just a few airy irregular, curved, separated, naturally tapered strands with tiny gaps from the skin, clean skin visible between the brows. Soft single row of fine tapered dark-brown upper lashes rooted at the lids, short inside and slightly longer outside, no heavy mascara. Preserve her subtle makeup. Plain light lavender sleeveless athletic tank, broad straps and round scoop neck. Gentle neutral studio exposure with a large soft frontal light slightly above eye level and diffuse fill. A uniformly flat matte medium teal backdrop, approximately #60AFAC, perfectly plain and well separated from skin, lavender and hair. No vignette, texture, cast shadow, graphics, letters, borders or panel divisions. Square 1:1 crop, single subject, centered, bun top approximately 6% below the frame top, chin approximately 74% down, full hair silhouette with generous room at both sides. Natural optical detail, no retouching or stylization.
```

### ai-side.png

```text
One square photorealistic studio portrait. Draw the exact 90-degree lateral profile of the same fictional adult Luna V6 from these two AI design images. Image 1, the square teal-background portrait, defines the framing, expression, color, wardrobe and finished hairstyle. Image 2 is the original face design for identity. Return only the profile image. Imagine the woman and her entire torso rotating as one rigid unit through exactly 90 degrees from image 1. She now faces directly to the LEFT edge of the picture with her nose pointing horizontally left. Her gaze is straight ahead to the left, never at the viewer. The full skull, hairline, back of the head, single high bun, ear, neck, shoulders and chest share that rotation. True flat side elevation with just ONE eye, one eyebrow, one nostril and one pearl stud visible, near and far shoulders aligned, far cheek and far eyelashes completely occluded. Eye-level distant long-lens perspective, no tilt in any axis, chin level. Give full breathing space around her whole silhouette on both sides and above the bun. Square 1:1, bun top about 5–6% from top, eye about 45% from top, tip of chin about 70% down; show the neck, shoulder and upper chest in light lavender scoop neck athletic tank.
Preserve her particular identity, age, delicate skin texture, gently projecting smooth forehead, modest low nasal root and small softly rounded nose with natural tip, warm brown almond eye with short fine dark brown upper lashes, subtle lids and soft brows, natural pink closed lips and rounded, softly tapered chin with gentle jaw underneath. Relaxed neutral at rest, lips together, no smile or teeth, matching image 1 exactly. Same deep espresso brown hair pulled up and back with a little natural lift into a compact round wrapped high bun on the upper rear of her head, partially behind the crown, same fine wispy fringe with a little air in front of her forehead, subtle flyaways and a couple of delicate strands at the temple. Keep the one small white pearl stud on the visible earlobe. Soft even large-source frontal studio light, gentle fill, neutral color and same perfectly plain matte medium teal background as image 1, about #60AFAC with no gradients, halos or shadows. No graphics, text, extra panels, glamour filter or cosmetic changes.
```

### ai-45.png

```text
Create a single new studio portrait of the same fictional adult Luna V6. Use the exact profile in the first picture as the starting viewpoint and swing the camera towards her front by half a right angle for a strong three-quarter view. The second picture is the other end of this camera arc, her front view. Show the point EXACTLY halfway on that arc, facing diagonally toward the left edge of the picture. Yaw 45 degrees. Retain the sense of depth in the first view. The tip of her nose should just reach the left outline of her far cheek with a very narrow sliver of cheek still showing. From this position the bridge of the nose overlaps the far eye's inner corner, the far eye appears about half as wide as the near eye and the near ear with the small pearl is fully visible. She looks straight ahead in the direction of her nose, eyelids level, no raised gaze. The whole subject turns equally, including face, back of head, bun, chest and shoulders. Use an eye-level long telephoto lens with very little perspective. Upright, no head tilting, no twisting.
Keep her unique identity and clothing unchanged. Same relaxed, closed lips, no teeth and no smile. Maintain the same smooth softly rounded chin, oval jawline, youthful complexion, rich brown eyes, delicate makeup, natural pink lips, fine dark-brown eyelashes, deep espresso brown hair swept up into a single compact high bun, a few wispy separated tapered hair strands floating across her forehead and near her ear. Plain solid medium teal seamless background exactly like the references, same soft diffuse frontal lighting and natural pores. Single head and shoulders centered in one 1:1 square frame at the scale of the supplied portraits, showing all of her hair with clear space on top, the chin 70 percent down, full neck and visible shoulders in her same pale lavender scoop-neck tank. Photorealistic character design, no text, vignetting, panels, extra faces, retouching or graphics.
```

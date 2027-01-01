# Luna 緊身衣三視圖與 GLB 修模流程

## 整段交給建模助手

> 先保存目前的 Luna GLB、造型版本和 SHA-256。用 Body Lab 由實際 GLB 渲染正面、左向 45°、左向 90° 三視圖。三個視角都使用同一件超貼身、不透明、霧面藍灰色 V 領長袖連身緊身衣。領口要看得到自然胸溝，不靠衣服擠壓、加墊或畫陰影改變形狀。緊身衣只用於量測預覽，遊戲服裝保持原樣。
>
> 將這張三視圖連同下段 ImageGen 指令交給圖片工具。保存選定的 AI 原圖、提示詞與原始渲染。先核對視角、頭身比例與姿勢。固定同一張 AI 圖作為本輪標的，後續只更新右邊的 GLB。對照頸根、鎖骨、胸上緣、峰點、下緣和上腹，列出要改和要保留的部位。上腹前線保持垂直，即使 AI 畫斜也不要照搬。
>
> 修改生成 GLB 的程式和實際網格，檢查法線及接縫。以相同鏡頭重渲染。左邊放 AI 原圖，右邊放新版 GLB，正面和 45° 看左右對稱、內外緣和陰影，90° 從下巴到上腹畫線，另看頸根放大。紅線是 AI，綠線是 GLB。兩邊都畫本圖實線和對方虛線，提供無線版。在 Body Lab 比修前修後的峰高、峰距、下緣轉角和上腹前傾角。另交付實際服裝的改前、改後畫面和動作檢查。差距仍明顯就回修 GLB，不拉伸對照圖，不用新生成的圖掩蓋差異。完成後依專案規則測試、合併和核對部署。

## 給 ImageGen

只附上原始 GLB 的 `suit.png`。已有指定 AI 目標就沿用它。以下是同一要求的中英文版本，擇一使用。

> 請製作給 Blender 建模師改善 Yoga2 的 Luna GLB 用的三視圖。附件是現有 3D 模型，請以它為準。只輸出一張橫幅，比例 2.1 比 1，盡量為 1680 × 800。從左到右為正面、朝左 45°、朝左正側面 90°。三格都是同一位成年女教練，從髮髻頂端到大腿中段。保持原有臉型、髮髻、耳釘、下巴、肩寬、軀幹長度、腰臀和手臂姿勢。正交鏡頭，站直、頭不偏轉，眼睛、肩峰、腰線與髖部等高。
>
> 三格穿同一件不透明、超貼身、霧面藍灰色 V 領長袖連身緊身衣。保留原領口與自然可見的胸溝。不加墊、不上托、不放大體積。從下巴、頸前、鎖骨到上胸要平順，頸根沒有突然的凹口。保留胸峰高度和左右間距，上緣緩斜，下緣圓滑接到肋骨，腹部前線近乎垂直。只用柔和棚燈表現體積，避免人為深色陰影、裝飾線和皺褶。保留遊戲 3D 風格、淺灰純色背景，無文字、標線、道具、場景。

> Create a GLB improvement reference sheet for a 3D modeling artist working on the existing Yoga2 game avatar Luna. The supplied image is the real current GLB rendered in three orthographic views. Return ONE wide landscape 2.1:1 turnaround sheet, as close to 1680 by 800 as possible, with the same framing, same left-to-right order, and matching registration. Show one identical adult East Asian yoga instructor in her early thirties three times: front, 45 degrees facing left, and true left-facing 90-degree profile. Keep her identity, face, ear studs, hair bun, jaw, shoulders, torso length, waist, hips and arm pose fixed in all three views. The same fully opaque, ultra close-fitting matte slate blue long sleeve athletic unitard with a V neckline exactly as in the source must be worn in every view. Preserve the neckline and the natural visible separation at the upper chest. No added padding, push-up, exaggerated volume, decorative seams or fabric folds. Soft neutral studio light, a seamless uniform light gray background, no props, text or marks. The goal is a subtle high-resolution sculpt refinement. Make a continuous curve from the underside of the jaw to the front of the neck, clavicle and upper chest, with no abrupt hollow. Maintain the current high point and spacing of the chest forms. Refine the lower contour into a smooth arc meeting the ribcage and preserve the vertical upper abdominal wall in side view. Avoid changing the shape with painted shadows. Preserve the neutral standing pose and the alignment of all landmarks. No new pose, no perspective, no rotation of the head. Show from the top of the bun to mid-thigh exactly like the source. Preserve the stylized 3D game look.

## 重現步驟

從專案根目錄執行，沿用 [Body Lab](README.md) 的 Chrome、Node 及 Python 環境。下例使用 01 的試穿檔。先備份，不能用候選檔回填基準。

```sh
lab=tools/coach-glb/body-lab
out=test-results/luna-study
mkdir -p "$out/before"
cp coaches/Luna-Petal.glb "$out/before.glb"
npm run build
node "$lab/views.cjs" "$out/before.glb" "$out/before" --suit
```

把 `before/suit.png` 交給 ImageGen，選定結果另存為 `target.png`，不要覆寫原始三視圖。以下每次改模後重跑。若只比對現有 GLB，可將相同的未修改檔案複製為 `candidate.glb`，此時不能宣稱已改善模型。

```sh
uv run --with numpy --with scipy --with pillow --with jpeglib==1.0.2 \
  tools/coach-glb/luna_petal.py "$out/candidate.glb" "$out/assets"
node "$lab/views.cjs" "$out/candidate.glb" "$out" --suit
python3 "$lab/measure.py" "$out/candidate.glb" "$out" --compare "$out/before.glb"
python3 "$lab/report.py" "$out"
node "$lab/suit-report.mjs" "$out" "$out/target.png"
```

開啟 `suit.html` 查看 AI 與 GLB，開啟 `index.html` 查看前後量測。三視圖須保留淺色背景、相同構圖與三等分欄位。先關線確認裁切與角度。側面沿每列最前方描線，AI 以背景分界估算，GLB 以獨立黑白投影取得。頭髮、手臂、背景或視角偏移都可能讓描線失真。遇到遮擋應先調整來源，不能把影像偏差換算成精確人體尺寸。上腹角度使用實際模型 1010 至 1080 mm 的前緣，零度為垂直。

生成參考圖不會自動更新遊戲。01 沿用原教練的骨架及換裝資料，需同時驗證實際換裝、離館、重開、還原和動作。發版依 [GLB Release Flow](../../../docs/GLB_RELEASE_FLOW.md) 辦理。正式教練 GLB 的驗收不可用參考圖取代。

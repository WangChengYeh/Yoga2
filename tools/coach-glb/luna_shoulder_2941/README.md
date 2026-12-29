# Luna 雙肩 #2941（合併於 #2942）

輸入是 0.20.140 的 ea26e3fe，輸出 c6d6ec2e 是下一步 #2945 的來源。收順雙肩前後以及袖口，保留背中線、骨架與權重。使用 Python 3.12、NumPy 1.26.4、SciPy 1.15.3、Pillow 13。在專案根目錄執行以下指令，以歷史版本驗證。

```sh
git show 09524f65b^:public/models/luna-v2.glb > /tmp/before-2941.glb
python3 tools/coach-glb/luna_shoulder_2941/build.py /tmp/before-2941.glb /tmp/shoulder.glb
git show 09524f65b:public/models/luna-v2.glb | cmp - /tmp/shoulder.glb
```

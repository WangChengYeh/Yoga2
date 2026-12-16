"""README.md's picture: Luna in a show, in a lesson, and the town, side by side as a phone shows them. Make it again
whenever she or the town changes (python3 with Pillow):

  for id in athlete beach; do PICTURE_SCALE=2 node scripts/building-pictures.mjs $id; done
  python3 scripts/readme-picture.py
"""
from PIL import Image, ImageDraw

PICTURES = ['athlete/show-0027', 'beach/lesson', 'beach/town']
W, H, GAP, ROUND = 428, 800, 20, 28
out = Image.new('RGB', (W * 3 + GAP * 2, H), 'white')
mask = Image.new('L', (W * 2, H * 2), 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, W * 2 - 1, H * 2 - 1), ROUND * 2, fill=255)
mask = mask.resize((W, H), Image.LANCZOS)
for i, name in enumerate(PICTURES):
    out.paste(Image.open(f'test-results/building/{name}.jpg').convert('RGB').resize((W, H), Image.LANCZOS), (i * (W + GAP), 0), mask)
out.save('docs/images/readme.jpg', quality=88)

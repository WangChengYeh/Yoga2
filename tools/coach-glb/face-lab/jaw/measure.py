"""Read 2D mouth span from the aligned face crop, not from the full camera frame."""
import sys
from pathlib import Path
from compare_views import face,part,read,chin,corner,MM

for folder in map(Path,sys.argv[1:]):
    for label in ['rest','normal','emphasis','smile']:
        root=folder/label
        a=face(part(read(str(root/'near-0.png'))))
        print(folder.name,label,round(abs(a[291,0]-a[61,0])/MM,2),corner(chin(read(str(root/'depth-0.png')))),flush=True)

"""Small pictures of the 造型 (issue 1147, the person: 「造型要給小圖」): each GLB drawn once by Blender from the front, head to knees,
kept beside the GLBs (thumbs/<id>.jpg on the Drive folder yoga2), never in GitHub.

    GET /api/outfit/<id>/thumb.jpg   image/jpeg 150 × 200; 404: no such GLB; 503: no Blender on this Mac

One drawing at a time (each about 2 s); the rest wait for it.
"""
import os, shutil, subprocess, threading

from outfits import ID_RE, OutfitError

HERE = os.path.dirname(os.path.abspath(__file__))
WIDE, TALL = 150, 200


def find_blender(env=os.environ):
    """COACH_BLENDER, else Blender.app, else blender on PATH (as scripts/coach/tools.mjs)."""
    if env.get('COACH_BLENDER'):
        return env['COACH_BLENDER']
    for folder in ('/Applications', os.path.expanduser('~/Applications')):
        app = os.path.join(folder, 'Blender.app/Contents/MacOS/Blender')
        if os.path.isfile(app):
            return app
    return shutil.which('blender')


class OutfitThumbs:
    def __init__(self, outfits, blender=find_blender, run=subprocess.run):
        self.outfits, self.blender, self.run = outfits, blender, run
        self.folder = os.path.join(outfits.keep, 'thumbs')
        self.lock = threading.Lock()

    def path(self, outfit_id):
        return os.path.join(self.folder, f'{outfit_id}.jpg')

    def get(self, outfit_id):
        """The picture's bytes; drawn the first time it is asked for."""
        if not ID_RE.match(outfit_id or ''):
            raise OutfitError(400, 'bad id')
        glb = self.outfits.path(outfit_id)
        if not os.path.isfile(glb):
            raise OutfitError(404, 'no such outfit')
        out = self.path(outfit_id)
        with self.lock:
            if not os.path.isfile(out) or os.path.getmtime(out) < os.path.getmtime(glb):
                blender = self.blender()
                if not blender:
                    raise OutfitError(503, 'no Blender here')
                os.makedirs(self.folder, exist_ok=True)
                part = out + '.part.jpg'
                self.run([blender, '-b', '--factory-startup', '-P', os.path.join(HERE, 'outfit_thumb_blender.py'), '--', glb, part, str(WIDE), str(TALL)],
                         capture_output=True, timeout=180, check=False)
                if not os.path.isfile(part):
                    raise OutfitError(500, 'not drawn')
                os.replace(part, out)
        with open(out, 'rb') as f:
            return f.read()

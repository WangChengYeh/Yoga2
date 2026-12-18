"""Whose each 造型 is (issue 1087; the person, 2026-12-19: 「這都是Claude 要做，ChatGPT 負責從照片到GLB」): outfits.py makes the GLB,
this only remembers which player string asked for it, so that a string lists its coaches as it lists its buildings (issue 1084).

    POST /api/outfit                     X-Player-Id (16 hex, may be missing): the one sent becomes that player's
    POST /api/outfit/<id>/claim          X-Player-Id: one made before owners becomes this player's, once; another's → 409
    GET  /api/player/<16 hex | name>/outfits   [{"id", "coach"}]: that player's made ones, oldest first; nothing of the picture

Kept in one small file beside the GLBs (the Drive folder yoga2, outfit-owners.json { outfit id: player }), never in the outfit's own
state, which outfits.py writes anew. A name (buildings/names.json) lists the outfits of all its devices, the same as for buildings.
"""
import json, os, re, threading

from outfits import ID_RE, OutfitError

NAME_RE = re.compile(r'^[a-z][a-z0-9_-]{2,31}$')


class OutfitOwners:
    def __init__(self, outfits, names=dict):
        self.outfits, self.names = outfits, names
        self.file = os.path.join(outfits.keep, 'outfit-owners.json')
        self.lock = threading.Lock()

    def read(self):
        try:
            with open(self.file, encoding='utf-8') as f:
                got = json.load(f)
            return {k: v for k, v in got.items() if ID_RE.match(k) and ID_RE.match(str(v))}
        except (OSError, ValueError, AttributeError):
            return {}

    def save(self, owners):
        with open(self.file + '.part', 'w', encoding='utf-8') as f:
            json.dump(owners, f, sort_keys=True)
        os.replace(self.file + '.part', self.file)

    def own(self, outfit_id, player):
        """At sending: the sender's, when it has no owner yet. No string, nothing kept."""
        if not ID_RE.match(outfit_id or '') or not ID_RE.match(player or ''):
            return
        with self.lock:
            owners = self.read()
            if outfit_id not in owners:
                self.save({**owners, outfit_id: player})

    def claim(self, outfit_id, player):
        if not ID_RE.match(player or ''):
            raise OutfitError(400, 'bad player')
        self.outfits.state(outfit_id)  # 400 or 404 when there is none
        with self.lock:
            owners = self.read()
            if owners.get(outfit_id, player) != player:
                raise OutfitError(409, 'taken')
            if outfit_id not in owners:
                self.save({**owners, outfit_id: player})
        return {'owner': True}

    def made(self, owner):
        """One player's made ones (by a device's string or a name), oldest GLB first."""
        if not (ID_RE.match(owner or '') or NAME_RE.match(owner or '')):
            raise OutfitError(400, 'bad player')
        names = self.names()
        # A device's string that goes by a name (names.json) is that name: its outfits are those of all the name's devices (「我的造型？cywang」).
        named = next((n for n, devices in names.items() if owner in devices), owner)
        whose = {owner, named, *names.get(named, [])}
        found = []
        for outfit_id, player in self.read().items():
            if player not in whose:
                continue
            try:
                now = self.outfits.state(outfit_id)
            except OutfitError:
                continue
            path = self.outfits.path(outfit_id)
            if now.get('state') == 'done' and os.path.isfile(path):
                found.append((os.path.getmtime(path), {'id': outfit_id, **({'coach': now['coach']} if now.get('coach') else {})}))
        return [one for _, one in sorted(found, key=lambda pair: pair[0])]

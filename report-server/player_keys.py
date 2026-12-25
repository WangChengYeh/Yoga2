#!/usr/bin/env python3
"""Who may change what a player string has made (issue 2088). The string is meant to be seen: friends list by it and the public list shows it, so it is no
proof of who asks. Each device makes a key of its own (src/devices/net/player.js, 64 hex), shows it to nobody and sends it as X-Player-Key with what it
changes. Kept here: only its SHA-256, in the Drive folder yoga2 (player-keys.json { string: [hash, …] }: a player's devices).

- A string that has nothing yet: the first key that comes with it is its own. Nobody has been shown that string.
- A string that has made ones but no key (players from before keys): shown in public already, so the first to come may be anyone. The device is given a
  code of six digits, and the person at this Mac accepts it after hearing it from the player:
      python3 report-server/player_keys.py            the codes that wait
      python3 report-server/player_keys.py accept 123456
- A new phone comes in with a binding code (buildings.py pair_take), which only a device with a key can ask for.
"""
import hashlib, json, os, re, secrets, sys, threading, time

from limits import HourDay

ID_RE, KEY_RE, CODE_RE = re.compile(r'^[0-9a-f]{16}$'), re.compile(r'^[0-9a-f]{64}$'), re.compile(r'^[0-9]{6}$')
WAITS_SECONDS, WAITING_MOST, DEVICES_MOST = 7 * 24 * 3600, 200, 12
WAITING_EACH = 3              # codes one player's string has waiting
NEW_HOUR, NEW_DAY = 30, 2000  # new keys and codes: an address in an hour, all in a day (issue 2410)


class KeyRefused(Exception):
    """why: 'key' (none, or not this player's), 'old' (a player from before keys; code: to be accepted at the Mac) or 'many' (asked too often)."""

    def __init__(self, why, code=''):
        super().__init__(why)
        self.why, self.code = why, code

    def answer(self):
        if self.why == 'many':
            return {'error': '現在太多人在登記，晚一點再試。', 'why': 'many'}
        # The page says what to do by `why` (src/devices/net/player.js refused); these words are for a page that does not know it.
        return {'error': f'要先確認這些是你做的：按「回報問題」，在說明裡打上確認碼 {self.code}。' if self.why == 'old' else '這支手機還不能修改。在原本的手機按「綁定新手機」拿 6 位數，再到這支手機「輸入綁定碼」。',
                'why': self.why, **({'code': self.code} if self.code else {})}


def digest(key):
    return hashlib.sha256(key.encode()).hexdigest()


class PlayerKeys:
    """keep: the Drive folder yoga2; has_made(string): it owns something here already."""

    def __init__(self, keep, has_made=lambda player: False, now=time.time):
        self.file, self.waiting_file = os.path.join(keep, 'player-keys.json'), os.path.join(keep, 'player-keys-waiting.json')
        self.has_made, self.now, self.lock, self.news = has_made, now, threading.Lock(), HourDay()

    def new(self, ip):
        """One more to be written down, or KeyRefused before anything is."""
        if self.news.take(ip or '?', NEW_HOUR, NEW_DAY, self.now()):
            raise KeyRefused('many')

    @staticmethod
    def read(path):
        """{} when there is no such file. One that cannot be read is an error: taken for empty, every player would be anyone's."""
        try:
            with open(path, encoding='utf-8') as f:
                return json.load(f)
        except FileNotFoundError:
            return {}

    @staticmethod
    def save(path, what):
        with open(path + '.part', 'w', encoding='utf-8') as f:
            json.dump(what, f, sort_keys=True)
        os.replace(path + '.part', path)

    def maker(self, player, key, ip=''):
        """Whose a thing sent now becomes. A player from before keys may still make new ones; a string that has a key, only with it."""
        if not ID_RE.match(player or ''):
            return ''
        try:
            self.check(player, key, ask=False, ip=ip)
        except KeyRefused as refused:
            if refused.why == 'key':
                with self.lock:
                    if self.read(self.file).get(player):
                        raise
        return player

    def add(self, player, hashed):
        """Under the lock: this key is one of the player's from now on."""
        known = self.read(self.file)
        mine = [h for h in known.get(player, []) if h != hashed]
        self.save(self.file, {**known, player: [*mine[-(DEVICES_MOST - 1):], hashed]})

    def check(self, player, key, ask=True, ip=''):
        """This device may change the player's things, or KeyRefused. ask: False for what the app does by itself: no code is made for it."""
        if not ID_RE.match(player or '') or not KEY_RE.match(key or ''):
            raise KeyRefused('key')
        hashed = digest(key)
        with self.lock:
            mine = self.read(self.file).get(player)
            if mine:
                if not any(secrets.compare_digest(h, hashed) for h in mine):
                    raise KeyRefused('key')
                return
            if self.has_made(player):
                raise KeyRefused('old', self.wait(player, hashed, ip) if ask else '')
            self.new(ip)
            self.add(player, hashed)

    def wait(self, player, hashed, ip=''):
        """The code for this device's asking: the same one while it waits. One given is never pushed out by those who ask after it (issue 2410)."""
        now = self.now()
        waiting = {c: w for c, w in self.read(self.waiting_file).items() if w['at'] > now - WAITS_SECONDS}
        for code, w in waiting.items():
            if (w['player'], w['hash']) == (player, hashed):
                return code
        if len(waiting) >= WAITING_MOST or sum(w['player'] == player for w in waiting.values()) >= WAITING_EACH:
            raise KeyRefused('many')
        self.new(ip)
        code = next(c for c in iter(lambda: f'{secrets.randbelow(10 ** 6):06d}', None) if c not in waiting)
        self.save(self.waiting_file, {**waiting, code: {'player': player, 'hash': hashed, 'at': now}})
        return code

    def bind(self, player, key):
        """A new phone that gave a right binding code. Without a key (an older page) it lists, and changes nothing."""
        if KEY_RE.match(key or ''):
            with self.lock:
                self.add(player, digest(key))

    def accept(self, code):
        with self.lock:
            waiting = self.read(self.waiting_file)
            one = waiting.pop(code, None) if CODE_RE.match(code or '') else None
            if not one or one['at'] <= self.now() - WAITS_SECONDS:
                return ''
            self.add(one['player'], one['hash'])
            self.save(self.waiting_file, waiting)
        return one['player']


def main(args, keep):
    keys = PlayerKeys(keep)
    if args[:1] == ['accept'] and len(args) == 2:
        player = keys.accept(args[1])
        print(f'accepted: this device may change what {player} has made' if player else 'no such code (or older than 7 days)')
        return 0 if player else 1
    for code, w in sorted(keys.read(keys.waiting_file).items(), key=lambda pair: pair[1]['at']):
        print(code, w['player'], time.strftime('%Y-%m-%d %H:%M', time.localtime(w['at'])))
    return 0


if __name__ == '__main__':
    from server import drive_folder
    sys.exit(main(sys.argv[1:], drive_folder()) if drive_folder() else 'No Google Drive folder yoga2 here')

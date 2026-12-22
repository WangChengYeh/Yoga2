"""The host's one limit on how often (#1605): so many per address in the last hour, so many a day (UTC) in all.

It was written four times (reports, outfits, buildings, pets). The building and pet copies counted "today" from the
per-address lists, which keep only the last hour, so their daily cap never held. Each caller turns a refusal into
its own error and words."""
import threading
import time


class HourDay:
    def __init__(self):
        self.lock, self.by_ip, self.day = threading.Lock(), {}, (time.strftime('%Y-%m-%d', time.gmtime()), 0)

    def take(self, ip, per_hour, per_day, now=None):
        """Counts one and returns 0; or counts nothing and returns the seconds until one more is taken."""
        now = time.time() if now is None else now
        with self.lock:
            day = time.strftime('%Y-%m-%d', time.gmtime(now))
            if self.day[0] != day:
                self.day = (day, 0)
            self._forget(now)
            recent = self.by_ip.get(ip, [])
            if len(recent) >= per_hour or self.day[1] >= per_day:
                ip_wait = recent[0] + 3600 - now if len(recent) >= per_hour else 0
                day_wait = 86400 - now % 86400 if self.day[1] >= per_day else 0
                return max(1, int(max(ip_wait, day_wait)) + 1)
            self.by_ip[ip] = recent + [now]
            self.day = (day, self.day[1] + 1)
            return 0

    def _forget(self, now):
        # Each address keeps only its last hour; one not seen for an hour is gone (issue 1753: they were kept for ever).
        self.by_ip = {ip: kept for ip, kept in ((ip, [t for t in times if now - t < 3600]) for ip, times in self.by_ip.items()) if kept}

    def wait(self, ip, per_hour, now=None):
        """Counts nothing: the seconds until this address has fewer than per_hour in the last hour (0: now)."""
        now = time.time() if now is None else now
        with self.lock:
            self._forget(now)
            recent = self.by_ip.get(ip, [])
            return max(1, int(recent[0] + 3600 - now) + 1) if len(recent) >= per_hour else 0

    def count(self, ip, now=None):
        """Counts one for this address, with no daily cap (wrong binding codes, issue 1753)."""
        now = time.time() if now is None else now
        with self.lock:
            self._forget(now)
            self.by_ip[ip] = self.by_ip.get(ip, []) + [now]

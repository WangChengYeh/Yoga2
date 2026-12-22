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
            recent = [t for t in self.by_ip.get(ip, []) if now - t < 3600]
            if len(recent) >= per_hour or self.day[1] >= per_day:
                ip_wait = recent[0] + 3600 - now if len(recent) >= per_hour else 0
                day_wait = 86400 - now % 86400 if self.day[1] >= per_day else 0
                return max(1, int(max(ip_wait, day_wait)) + 1)
            self.by_ip[ip] = recent + [now]
            self.day = (day, self.day[1] + 1)
            return 0

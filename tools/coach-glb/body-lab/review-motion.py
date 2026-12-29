"""Compare Body Lab whole-motion exports. Exit 2 when review is required."""
import csv
import math
import sys

def load(path):
    result = {}
    with open(path, newline='') as source:
        for row in csv.DictReader(source):
            key = (row['pose'], float(row['time_s']), row['region'])
            if key in result or not all(math.isfinite(float(v)) for k,v in row.items() if k not in ('region','pose')):
                raise ValueError(key)
            result[key] = row
    if not result:
        raise ValueError('No measurements')
    return result

before, after = map(load, sys.argv[1:])
out = csv.writer(sys.stdout, lineterminator='\n')
out.writerow(['pose','time_s','region','review','before','trial'])
count = 0
for key in sorted(before.keys() | after.keys()):
    if key not in before or key not in after:
        out.writerow([*key,'unmatched','',''])
        count += 1
        continue
    a,b = before[key], after[key]
    for field,change in [('fold_deg',10), ('compressed',5), ('stretched',5), ('cross_pairs',10)]:
        if float(b[field])-float(a[field]) >= change:
            out.writerow([*key,field,a[field],b[field]])
            count += 1
print(f'{len(after)} samples, {count} review flags', file=sys.stderr)
sys.exit(2 if count else 0)

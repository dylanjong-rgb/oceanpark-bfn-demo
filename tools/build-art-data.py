import re, sys, json
base = sys.argv[1]
s = open(base + '/js/app.js', encoding='utf8').read()
def grab(name):
    m = re.search(r'const ' + name + r' = \{(.*?)\n\};', s, re.S)
    assert m, name
    body = m.group(1)
    out = {}
    for k, rows in re.findall(r'(\w+): \[(.*?)\]', body, re.S):
        out[k] = re.findall(r'"([.#]+)"', rows)
    return out
data = {"tier": grab('ART'), "grow": grab('GROW_ART')}
for k, v in data.items():
    for kk, rows in v.items(): assert rows and len(set(map(len, rows))) == 1, (k, kk)
open(base + '/ds/art-data.js', 'w', encoding='utf8').write(
    "// Generated from js/app.js (ART, GROW_ART) by the design-system build step.\n"
    "// Do not edit by hand: change the maps in js/app.js, then run: python tools/build-art-data.py .\n"
    "window.BFN_ART = " + json.dumps(data, indent=1) + ";\n")
print({k: list(v) for k, v in data.items()})

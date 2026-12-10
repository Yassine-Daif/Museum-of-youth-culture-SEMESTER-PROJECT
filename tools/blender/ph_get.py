# Downloads Poly Haven (CC0) models as glTF 1k and textures as 1k jpg into <out>/<id>/
import json, os, sys, urllib.request, time
OUT = sys.argv[1]
MODELS = sys.argv[2].split(',')
TEXTURES = sys.argv[3].split(',') if len(sys.argv) > 3 else []
UA = {'User-Agent': 'student-museum-project/1.0 (educational)'}
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return r.read()
def save(path, url):
    if os.path.exists(path): return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(get(url))
for m in MODELS:
    f = json.loads(get(f'https://api.polyhaven.com/files/{m}'))
    g = f['gltf']['1k']['gltf']
    save(f'{OUT}/{m}/{m}.gltf', g['url'])
    for rel, inc in g['include'].items():
        save(f'{OUT}/{m}/{rel}', inc['url'])
    print('model', m, flush=True)
for t in TEXTURES:
    f = json.loads(get(f'https://api.polyhaven.com/files/{t}'))
    for key, name in [('Diffuse', 'diff'), ('nor_gl', 'nor'), ('Rough', 'rough')]:
        if key in f: save(f'{OUT}/{t}/{name}.jpg', f[key]['1k']['jpg']['url'])
    print('texture', t, flush=True)

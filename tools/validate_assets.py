from pathlib import Path
import struct, hashlib, math
import trimesh
root=Path(__file__).resolve().parent.parent
files=sorted((root/'public/assets/models').glob('*.glb'))
assert len(files)==13, f'Expected 13 original GLB files, got {len(files)}'
total=0
for p in files:
    data=p.read_bytes()
    assert len(data)>=20, f'Too short: {p.name}'
    magic,version,size=struct.unpack_from('<4sII',data)
    assert (magic,version,size)==(b'glTF',2,len(data)), f'Invalid GLB header/length: {p.name}'
    scene=trimesh.load(p,force='scene')
    bounds=scene.bounds
    assert bounds is not None and all(math.isfinite(v) for v in bounds.flat), f'Bad bounds: {p.name}'
    assert max(bounds[1]-bounds[0])<500, f'Bad model scale: {p.name}'
    total+=len(data)
print(f'{len(files)}/13 original GLBs valid, bytes={total}, SHA-256 asset-manifest fingerprint='+hashlib.sha256(''.join(p.name+hashlib.sha256(p.read_bytes()).hexdigest() for p in files).encode()).hexdigest())

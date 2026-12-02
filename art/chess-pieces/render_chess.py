import numpy as np, assimp_py as a
from PIL import Image, ImageDraw
S='/tmp/claude-1000/-home-tharak-Documents-git-giant-robots/65a4b956-642f-4568-b428-f616b303cd19/scratchpad'
sc = a.import_file('/home/tharak/Documents/git/giant-robots/assets/chess-pieces/chess.fbx', a.Process_Triangulate | a.Process_PreTransformVertices | a.Process_JoinIdenticalVertices)
by_name = {m.name+str(m.material_index): m for m in sc.meshes}
# white set: material indices 2..7. Mesh name -> piece.
want = {'peon': 'Sphere.001', 'knight': 'Circle.012', 'queen': 'Circle.011', 'king': 'Circle.009', 'rook': 'Circle.016', 'bishop': 'Circle.010'}
mesh = {m.name: m for m in sc.meshes}
def load(m):
    v=np.asarray(m.vertices,dtype=float).reshape(-1,3); idx=np.asarray(m.indices,dtype=np.int64).reshape(-1,3)
    return v, idx
pieces={}
for piece,name in want.items():
    v,idx=load(mesh[name]); pieces[piece]=(v,idx,sc.materials[mesh[name].material_index])
# common scale: king's height -> 440 px at 1024 working size
kv=pieces['king'][0]; kh=kv[:,1].max()-kv[:,1].min()
W=1024; scale=880.0/kh
L=np.array([-0.35,0.55,0.75]); L/=np.linalg.norm(L)
def render(piece, factor=1.0):
    v,idx,mat=pieces[piece]
    base=mat.get('COLOR_DIFFUSE') if hasattr(mat,'get') else None
    c=np.array(eval(mat['COLOR_DIFFUSE'])) if isinstance(mat.get('COLOR_DIFFUSE'),str) else np.array([0.45]*3)
    # profile: x across, y up; centre on the piece's own bbox
    lo=v.min(0); hi=v.max(0); cx=(lo[0]+hi[0])/2; base_y=lo[1]
    p=np.column_stack([(v[:,0]-cx)*scale*factor, (v[:,1]-base_y)*scale*factor])
    tris=v[idx]
    n=np.cross(tris[:,1]-tris[:,0], tris[:,2]-tris[:,0]); nl=np.linalg.norm(n,axis=1,keepdims=True)+1e-9; n=n/nl
    shade=np.abs(n@L)*0.75+0.25
    depth=tris[:,:,2].mean(1)
    order=np.argsort(depth)
    img=Image.new('RGBA',(W,W),(0,0,0,0)); d=ImageDraw.Draw(img)
    screen=np.column_stack([p[:,0]+W/2, (W-70)-p[:,1]])  # base sits 60px above bottom
    for t in order:
        pts=[tuple(screen[k]) for k in idx[t]]
        col=tuple(int(min(255,255*c[0]*shade[t]*1.25)) for _ in range(1))
        g=int(min(255, 255*np.clip(c[0]*shade[t]*1.9,0,1)))
        d.polygon(pts, fill=(g,g,min(255,g+4),255))
    return img.resize((512,512), Image.LANCZOS)
for piece in want:
    render(piece).save(f'{S}/renders/{piece}.png')
# rook-base sizes for the five town levels
for i,f in enumerate([0.6,0.72,0.84,0.92,1.0],1):
    render('rook',f).save(f'{S}/renders/base{i}.png')
print('ok', {k:(round(float(v[0][:,1].max()-v[0][:,1].min())*scale*1,1)) for k,v in pieces.items()})

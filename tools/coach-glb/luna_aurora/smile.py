"""Couple the cheeks and eyes to the existing relaxed-to-speaking transition."""
import numpy as np
from copy import deepcopy
from weld_seam import read, write_dense, write_sparse


def ease(a, b, q):
    t = np.clip((q-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def pulse(x):
    return np.exp(-x*x)


def expression(xyz):
    """Common field in rig-space millimetres for every overlapping surface."""
    x,y,z = xyz.T
    side = np.sign(x-2.95)
    u = np.abs(x-2.95)
    front = ease(19,52,z)*ease(1446,1463,y)*ease(1567,1543,y)
    front *= ease(0,15,u)*ease(84,63,u)

    # Lift and round the cheek under the eye and gently widen it at the side.
    cheek = pulse((u-42)/24)*pulse((y-1475)/21)
    dx = 1.25*cheek
    dy = 3.50*cheek
    dz = 1.65*cheek

    # The lower lid rises more than the upper lid. Move the outer corner
    # with the cheek. The middle of the pupil stays near its resting height.
    band = pulse((u-37)/24)*pulse((y-1499)/12)
    corner = pulse((u-51)/12)*pulse((y-1500)/10)
    lower = ease(1503.8,1497.3,y)
    dx += .36*corner
    dy += band*(1.07*lower-.27*ease(1502,1508,y)) + .89*corner
    dz += .20*band

    # Small arch while addressing the viewer, with slight natural asymmetry.
    arch = pulse((u-35)/27)*pulse((y-1524)/9.5)
    dy += (1.55+.18*side)*arch
    dx += .27*arch
    dz += .12*arch
    return np.column_stack([side*dx, dy, dz])*front[:,None]


def iris(P, move):
    """Keep the pupil round as the visible eye narrows. Redistribute rows
    tangentially on the same surface, gathering near its two lid margins."""
    n=25*65
    p=P[:n].astype(float).reshape(25,65,3)
    q=p+move[:n].reshape(25,65,3)
    for j in range(9,51):
        a=p[:,j,1]
        b=q[:,j,1]
        t=(a[0]-a)/(a[0]-a[-1])
        loss=(a[0]-a[-1])-(b[0]-b[-1])
        near_lids=.5+4*(t-.5)**3
        y=b[0]+(a-a[0])+loss*near_lids
        w=.92*ease(9,21,j)*ease(50,39,j)
        y=b+w*(y-b)
        curve=q[::-1,j]
        move[:n].reshape(25,65,3)[:,j]=np.column_stack([
            np.interp(y,curve[:,1],curve[:,k]) for k in range(3)])-p[:,j]


def smile(g, strength=1.):
    """Preserve the closed face. Do not pulse the eyes on every syllable."""
    mesh=g.j['meshes'][0]
    assert mesh['extras']['targetNames'][:2] == ['mouthOpen','mouthClosed']
    for part in mesh['primitives']:
        if g.j['materials'][part['material']]['name'] not in {
                'Head','Lashes','LashesBrows','GlobeL','GlobeR','CorneaL','CorneaR'}:
            continue
        base=part['attributes']['POSITION']
        target=part['targets'][1]['POSITION']
        P=read(g,base)
        D=read(g,target)
        move=expression(P.astype(float)*1000)*(.001*strength)
        if not np.any(move): continue
        if g.j['materials'][part['material']]['name'].startswith(('Globe','Cornea')):
            iris(P,move)
            # The lid shell sits only .05 mm above the coarser face mesh.
            move[:,2]+=.00004*strength
        if part['targets'][0]['POSITION']==target:
            # Mira shares one all-zero displacement for both controls. Give
            # mouthClosed its own buffer so mouthOpen stays exactly neutral.
            source=deepcopy(g.j['accessors'][target])
            assert not np.any(D) and 'bufferView' in source
            source['bufferView']=len(g.views)
            g.views.append(D.tobytes())
            g.j['bufferViews'].append({'buffer':0,'target':34962})
            target=len(g.j['accessors'])
            part['targets'][1]['POSITION']=target
            g.j['accessors'].append(source)
        Q=(P+move).astype('f4')
        # Use the actual stored displacement so the neutral face is unchanged.
        R=(D.astype(float)+(P.astype(float)-Q)).astype('f4')
        write_dense(g,base,Q)
        put=write_sparse if 'sparse' in g.j['accessors'][target] else write_dense
        put(g,target,R)
    return g

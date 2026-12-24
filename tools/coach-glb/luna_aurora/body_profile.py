"""Subtle, bilateral body profile refinements in millimetres for Mira's Body."""
import numpy as np
from weld_seam import read,write_dense

def edit(g, amount=1.0):
    p=g.j['meshes'][0]['primitives'][0]
    a=p['attributes']
    assert g.j['materials'][p['material']]['name']=='Body'
    P=read(g,a['POSITION']).astype(float)*1000
    N=read(g,a['NORMAL']).astype(float)
    x,y,z=P.T; u=np.abs(x); side=np.sign(x)
    def ramp(a,b,v):
        t=np.clip((v-a)/(b-a),0,1)
        return t*t*(3.-2.*t)
    def bell(v): return np.exp(-v*v)
    cap=ramp(1315.,1304.,y)
    # Soften the inner arm and rib transitions at the axilla. Keep all skin bindings.
    armpit=ramp(164,201,u)*ramp(266,228,u)*bell((y-1228)/25)*ramp(31,-9,z)*ramp(-133,-92,z)
    ribs=bell((u-154)/26)*bell((y-1203)/40)*bell((z-37)/46)
    # Smooth the top of the shoulder into the biceps and set the shoulders just back.
    deltoid=bell((u-225)/62)*ramp(1250,1300,y)*bell((z+25)/69)
    upper=ramp(86,160,u)*ramp(344,230,u)*ramp(1150,1240,y)
    # A gentle contour along the upper chest and lower abdominal wall.
    collar=bell((y-1289+.092*(u-75))/10)*ramp(4,38,u)*ramp(147,104,u)*ramp(0,43,z)
    waist=bell((y-979)/63)*ramp(795,916,y)*ramp(1138,1060,y)
    X=side*(3.65*ribs-.75*armpit-.25*deltoid-1.3*waist*ramp(42,123,u))
    Y=-3.5*armpit+(2.1-2.1*bell((u-209)/29))*deltoid
    Z=-1.8*upper+1.35*collar-2.45*waist*ramp(-11,69,z)
    # Round the rear deltoid and scapular transition in three-quarter and side views.
    rear=ramp(-68,-97,z)*ramp(75,109,u)*ramp(221,167,u)
    Z+=rear*(6.20*bell((y-1241+.17*(u-138))/22)-.35*bell((y-1210)/16))
    field=amount*np.column_stack((X,Y,Z))*(cap*ramp(365,305,u)*ramp(834,914,y))[:,None]
    field[np.max(abs(field),axis=1)<.003]=0
    Q=P+field
    # Transport the original smoothed normals by the change in the surface normal.
    # Welding for the calculation only keeps the texture seams closed.
    U,first,idx=np.unique(P,axis=0,return_index=True,return_inverse=True)
    idx=idx.reshape(-1)
    tri=idx[g.acc(p['indices']).reshape(-1,3)]
    def unit(v):return v/np.maximum(1.e-12,np.linalg.norm(v,axis=1,keepdims=True))
    def face(V):
        a,b,c=V[first][tri].transpose(1,0,2)
        return np.cross(b-a,c-a)
    def vertex(f):
        R=np.zeros_like(U)
        for k in range(3):np.add.at(R,tri[:,k],f)
        return unit(R)
    f0=face(P);f1=face(Q)
    moved=np.any(field!=0,axis=1)
    dN=(vertex(f1)-vertex(f0))[idx]
    NN=N.copy(); NN[moved]=unit((N+dN)[moved])
    write_dense(g,a['NORMAL'],NN.astype(np.float32))
    write_dense(g,a['POSITION'],(Q*.001).astype(np.float32))
    cos=np.sum(unit(f0)*unit(f1),1)
    return {'moved':int(moved.sum()),'max_mm':round(float(np.linalg.norm(field,axis=1).max()),3),'highest_mm':round(float(y[moved].max()),3),'inversions':int((cos<0).sum()),'max_tilt':round(float(np.degrees(np.arccos(cos.clip(-1,1))).max()),2)}

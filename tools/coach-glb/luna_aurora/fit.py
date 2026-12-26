"""Sample the actual forward envelope of the scalp for the fringe."""
import numpy as np
from scipy.ndimage import map_coordinates,gaussian_filter,distance_transform_edt

def scalp(g):
    p=g.j['meshes'][0]['primitives'][1]
    pos=g.acc(p['attributes']['POSITION'])*1000
    tri=pos[g.acc(p['indices']).reshape(-1,3)]
    t=tri[(tri[:,:,1].max(1)>1460)&(tri[:,:,2].max(1)>0)]
    # A dense barycentric raster of the scalp and brow surface.
    out=np.zeros((206,211))
    for k in range(6):
        for j in range(6-k):
            V=(t[:,0]*k+t[:,1]*j+t[:,2]*(5-j-k))*.2
            X,Y,Z=V.T
            np.maximum.at(out,((Y.round().astype(int)-1450).clip(0,205),(X.round().astype(int)+105).clip(0,210)),Z)
    out=gaussian_filter(out[tuple(distance_transform_edt(out==0,return_distances=False,return_indices=True))],1.55)
    def conform(stripe,t):
        x,y,z=stripe.reshape(-1,3).T
        q=map_coordinates(out,[y-1450,x+105],mode='nearest',order=1)
        u=np.abs(x-3)
        def S(a,b,x):
            x=np.clip((x-a)/(b-a),0,1)
            return x*x*(3-2*x)
        active=S(88,69,u)*S(1498,1538,y)
        gap=np.maximum(z-q,0)
        z-=active*(gap-4.45*np.tanh(gap/8.0))
        return stripe
    return conform

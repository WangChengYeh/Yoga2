// Offline C9 reference. Use the uncompressed, original GLB bind coordinates.
export function applyC9({p, n, base, bends, lesson, rows, smooth}) {
  if (!rows) return;
  const gain = bends.map(b => smooth((b-15)/7)*(1-smooth((b-25)/20)));
  for (const [i,side,x,y,z,nx,ny,nz] of rows) {
    const w = gain[side];
    if (!w) continue;
    p.setXYZ(i,p.getX(i)+w*x,p.getY(i)+w*y,p.getZ(i)+w*z);
    const u = n.getX(i)+w*nx, v = n.getY(i)+w*ny, t = n.getZ(i)+w*nz, r = Math.hypot(u,v,t) || 1;
    n.setXYZ(i,u/r,v/r,t/r);
  }
  if (lesson === 'y1-child') nudge(11904,0,0,-.0007*smooth((bends[0]-119)/40));
  function nudge(i,x,y,z) {p.setXYZ(i,p.getX(i)+x,p.getY(i)+y,p.getZ(i)+z);}
  const squat = ['y1-squat','y1-power-squat','y1-squat-strength'].includes(lesson);
  if (!squat && lesson !== 'y1-tree') return;
  for (let i=0; i<p.count; i++) {
    const x=base[i*3]*1000,y=base[i*3+1]*1000,z=base[i*3+2]*1000;
    const right=x<0, bend=bends[+right];
    if (squat) {
      const w=Math.exp(-.5*(((Math.abs(x)-104)/25)**2+((y-525)/18)**2+((z+88)/20)**2));
      if(w>.01) nudge(i,0,0,-.0055*w*smooth((bend-70)/40)*(1-smooth((bend-111)/8)));
    } else if (y>=600 && y<=754 && z<=0) {
      const w=Math.exp(-.5*(((x-(right?-48:36))/10)**2+((y-674)/34)**2+((z+(right?75:64))/10)**2));
      if(w>.01) nudge(i,...(right?[-.38,-.72,.12]:[-.07,.75,.33]).map(v=>v*.0016*w*smooth((bend-90)/65)));
    }
  }
}

"""Hand traces on projected images. All vertices in the stated display frame."""
import math,csv,json,statistics
from pathlib import Path
# display width,height; estimated hip,knee,ankle; visible upper and lower edges.
rows=[
('warrior-2-front-1','戰士二式',800,531,(380,302),(283,375),(281,482),[(359,291),(337,304),(307,326),(284,344),(270,358),(265,370),(265,383)],[(401,322),(373,342),(350,356),(326,369),(309,378),(300,387),(299,396)],'畫面左腿'),
('lunge-side-1','弓箭步',534,800,(263,557),(161,631),(148,738),[(241,548),(222,553),(206,562),(188,577),(165,598),(150,613),(144,621),(142,633)],[(264,587),(244,596),(218,613),(195,628),(181,638),(176,645),(175,657)],'畫面左腿'),
('warrior-1-side-1','戰士一式',544,800,(209,495),(62,509),(85,651),[(180,465),(137,467),(107,471),(81,477),(54,484),(41,490),(36,504)],[(200,540),(172,539),(130,537),(105,533),(85,532),(75,535),(67,542)],'畫面左腿'),
('squat-side-1','深蹲',556,800,(442,410),(251,471),(331,679),[(380,387),(337,400),(299,413),(274,423),(245,441),(225,457),(216,473)],[(387,479),(360,480),(333,483),(310,487),(291,491),(280,495)],'近側腿，膝後重疊'),
('tree-front-1','樹式',534,800,(250,502),(173,574),(263,549),[(238,493),(219,501),(202,513),(188,527),(170,545),(158,560),(154,570)],[(279,523),(256,536),(232,544),(211,554),(195,566),(190,571)],'沿褲料折線估計，膝後重疊'),
('child-side-1','嬰兒式',800,531,(632,369),(478,407),(616,420),[(642,330),(594,344),(543,353),(516,363),(483,375),(455,389)],[(627,405),(600,407),(559,405),(526,405),(509,406),(492,413)],'沿褲料折線估計，膝後重疊'),
('MU01','環球小姐 01',700,386,(327,198),(335,268),(341,342),[(310,206),(312,219),(318,235),(322,250),(325,263),(326,275)],[(345,216),(345,229),(345,243),(345,257),(344,271)],'畫面左腿，低解析'),
('MU31','環球小姐 31',700,386,(373,184),(376,257),(376,331),[(360,196),(361,209),(364,224),(365,240),(367,252),(368,263)],[(386,187),(386,205),(385,220),(384,239),(384,259)],'畫面右腿，低解析'),
('MU91','環球小姐 91',700,386,(330,215),(335,278),(335,341),[(323,221),(325,244),(327,261),(329,275),(330,284)],[(342,229),(342,242),(342,254),(341,270),(339,284)],'畫面左腿，低解析')]
def proj(p,u):
 return (p[0]-h[0])*u[0]+(p[1]-h[1])*u[1]
def intersect(edge,t):
 for a,b in zip(edge,edge[1:]):
  x,y=proj(a,u)/L,proj(b,u)/L
  if min(x,y)<=t<=max(x,y) and x!=y:
   f=(t-x)/(y-x)
   return [a[i]+(b[i]-a[i])*f for i in (0,1)]
def angle(h,k,a):
 return math.degrees(math.acos(max(-1,min(1,sum((k[i]-h[i])*(a[i]-k[i]) for i in (0,1))/math.dist(k,h)/math.dist(k,a)))))
data=[]
with open('human.csv','w',newline='') as f:
 w=csv.writer(f,lineterminator='\n');w.writerow(['id','label','estimated_projected_bend_deg','station_pct','width_display_px','mid_100','x1','y1','x2','y2','note'])
 for key,title,W,H,h,k,a,l,r,note in rows:
  L=math.dist(h,k);u=[(k[i]-h[i])/L for i in (0,1)]
  cuts=[]
  for pct in [50,60,70,80,90]:
   p,q=intersect(l,pct/100),intersect(r,pct/100)
   if pct>=80 and ('重疊' in note): p=None
   if p is None or q is None:
    cuts.append(None);w.writerow([key,title,round(angle(h,k,a)),pct]+['']*6+['遮擋或輪廓不清']);continue
   width=math.dist(p,q)
   if pct==50:base=width
   ratio=round(100*width/base,1)
   cuts.append([p,q,ratio]);w.writerow([key,title,round(angle(h,k,a)),pct,round(width,2),ratio,*[round(i,2) for i in p+q],note])
  print(title,round(angle(h,k,a)),[c[2] if c else '-' for c in cuts])
  data.append([key,title,W,H,h,k,a,cuts,note])
Path('projected.json').write_text(json.dumps(data,ensure_ascii=False))

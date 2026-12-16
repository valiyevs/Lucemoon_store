import json,sys
from PIL import Image
jobs=json.load(open('/tmp/r3d/jobs.json')); out='/tmp/r3d/crop'
import os; os.makedirs(out,exist_ok=True)
for j in jobs:
  im=Image.open(f"/tmp/r3d/out/{j['key']}.png").convert('RGBA')
  a=im.split()[3].point(lambda v:255 if v>6 else 0); bb=a.getbbox()
  x0,y0,x1,y1=bb; w,h=x1-x0,y1-y0; s=int(max(w,h)*1.12); cx,cy=(x0+x1)//2,(y0+y1)//2
  c=Image.new('RGBA',(s,s),(0,0,0,0)); c.paste(im.crop((x0,y0,x1,y1)),((s-w)//2,(s-h)//2))
  c.resize((640,640),Image.LANCZOS).save(f"{out}/{j['key']}.png")
def sheet(keys,name,W=270,cols=4):
  rows=(len(keys)+cols-1)//cols; sh=Image.new('RGB',(W*cols,W*rows),(244,244,248))
  for i,k in enumerate(keys):
    im=Image.open(f"{out}/{k}.png"); bg=Image.new('RGBA',im.size,(255,255,255,255)); bg.alpha_composite(im)
    sh.paste(bg.convert('RGB').resize((W-8,W-8)),((i%cols)*W+4,(i//cols)*W+4))
  sh.save(name)
ks=[j['key'] for j in jobs]
for n in range(0,len(ks),16): sheet(ks[n:n+16],f'/tmp/r3d/s{n//16}.png')

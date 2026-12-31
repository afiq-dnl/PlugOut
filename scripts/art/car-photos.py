# Run from a folder that has cut/ in it; needs Pillow. Writes out/<id>.webp for assets/cars.
# cut/<id>.png -> out/<id>.webp : same width for every car, wheels on the same line, soft shadow under it
import sys,os,glob
from PIL import Image,ImageDraw,ImageFilter,ImageChops
W,H=960,540; Z=960/474
os.makedirs('out',exist_ok=True)
PLATE={'mercedes-eqa':(83,172,153,200),'hyundai-kona':(388,171,420,197),'audi-q8-e-tron':(43,164,100,193),'byd-atto-3':(371,157,433,186),'tesla-model-3':(47,180,121,211),
 'mercedes-eqc':(59,173,126,204),'bmw-ix':(21,171,55,197),'volvo-ex90':(53,170,118,197),'chery-omoda-e5':(67,168,119,198)}
ERASE={'proton-emas-5':[(238,221),(258,221),(265,232),(265,262),(238,262)],'proton-emas-7':[(388,214),(410,211),(410,232),(388,232)],
 'bmw-ix1':[(40,55),(61,55),(63,92),(40,92)],'kia-niro':[(288,191),(352,179),(352,214),(288,214)]}
def hull(p):
    h=[]
    for q in p:
        while len(h)>1 and (h[-1][0]-h[-2][0])*(q[1]-h[-2][1])-(h[-1][1]-h[-2][1])*(q[0]-h[-2][0])>=0: h.pop()
        h.append(q)
    return h
for f in sorted(glob.glob('cut/*.png')):
    k=os.path.basename(f)[:-4]; im=Image.open(f).convert('RGBA')
    im=im.crop(im.getchannel('A').point(lambda a:255 if a>40 else 0).getbbox())
    s=min((W-60)/im.width,(H-70)/im.height); im=im.resize((round(im.width*s),round(im.height*s)),Image.LANCZOS)
    car=Image.new('RGBA',(W,H),(0,0,0,0)); car.paste(im,((W-im.width)//2,H-34-im.height))
    if k in ERASE:
        a=car.getchannel('A'); ImageDraw.Draw(a).polygon([(x*Z,y*Z) for x,y in ERASE[k]],fill=0); car.putalpha(a)
    if k in PLATE:
        b=[v*Z for v in PLATE[k]]; m=Image.new('L',(W,H),0); ImageDraw.Draw(m).rounded_rectangle(b,8,fill=255)
        rgb=car.convert('RGB'); car=Image.merge('RGBA',(*Image.composite(rgb.filter(ImageFilter.GaussianBlur(11)),rgb,m.filter(ImageFilter.GaussianBlur(3))).split(),car.getchannel('A')))
    a=car.getchannel('A').load(); pts=[]
    for x in range(0,W,3):
        y=next((y for y in range(H-1,0,-1) if a[x,y]>128),None)
        if y: pts.append((x,y))
    lo=hull(pts); sh=Image.new('L',(W,H),0)
    ImageDraw.Draw(sh).polygon([(x,min(H-8,y+7)) for x,y in lo]+[(x,y-46) for x,y in reversed(lo)],fill=150)
    c=Image.new('RGBA',(W,H),(0,0,0,0)); c.putalpha(sh.filter(ImageFilter.GaussianBlur(8))); c.alpha_composite(car)
    c.save(f'out/{k}.webp',quality=82,method=5,alpha_quality=90)

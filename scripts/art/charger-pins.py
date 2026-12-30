# Charger pins from the approved design: lime bubble, pointer, soft shadow. Pointer tip sits PAD above the image's bottom edge.
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import json
import os; R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))+'/'
base=R+'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/'
g=json.load(open(base+'glyphmaps/MaterialCommunityIcons.json'))
K=4; P=3; u=K*P; PAD=8; H=34; TAIL=7; UP=5
lime=(193,255,114,255); back=(139,190,76,255); grey=(109,112,107,255); ink=(13,14,13,255); white=(255,255,255,255)
def make(name,w,fill,fg,icon,size,group=False):
    top=PAD+(UP if group else 0); W=w+2*PAD; HH=top+H+TAIL+PAD
    def sh(d,c,dy=0):
        d.rounded_rectangle((PAD*u,(top+dy)*u,(PAD+w)*u-1,(top+H+dy)*u-1),radius=H/2*u,fill=c)
        cx=W/2; y=top+H+dy
        d.polygon([((cx-7)*u,(y-1)*u),((cx+7)*u,(y-1)*u),(cx*u,(y+TAIL)*u)],fill=c)
    im=Image.new('RGBA',(W*u,HH*u),(0,0,0,0))
    s=Image.new('RGBA',im.size,(0,0,0,0)); sh(ImageDraw.Draw(s),(0,0,0,105),1); im.alpha_composite(s.filter(ImageFilter.GaussianBlur(3*u)))
    d=ImageDraw.Draw(im)
    if group:
        i=7; d.rounded_rectangle(((PAD+i)*u,(top-UP)*u,(PAD+w-i)*u,(top+H-UP)*u),radius=H/2*u,fill=back)
    sh(d,fill)
    f=ImageFont.truetype(base+'Fonts/MaterialCommunityIcons.ttf',int(size*u))
    d.text(((PAD+(w/2 if w==H else 7+9.5))*u,(top+H/2)*u),chr(g[icon]),font=f,fill=fg,anchor='mm')
    im.resize((W*P,HH*P),Image.LANCZOS).save(R+f'assets/map/{name}.png')
for n,f,fg in (('lime',lime,ink),('grey',grey,white)):
    make(f'dot-{n}',34,f,fg,'lightning-bolt',19)
    make(f'pill-{n}',58,f,fg,'lightning-bolt',19)
    make(f'pill-{n}-wide',68,f,fg,'lightning-bolt',19)
make('group',58,lime,ink,'ev-station',19,True); make('group-wide',70,lime,ink,'ev-station',19,True)

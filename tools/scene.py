# Original drawing: a crowd of men, seen from behind as silhouettes, with Israeli flags at dusk
import math,random
random.seed(7);W,H=1600,900;o=[]
def flag(x,y,w,ph,pole,op=1):
    h=w*.7;a=w*.055
    f=lambda u:math.sin(u*5.2+ph)*a*(.25+u)
    def band(v0,v1,c):
        n=16;t=[(x+w*i/n,y+h*v0+f(i/n)) for i in range(n+1)];b=[(x+w*i/n,y+h*v1+f(i/n)) for i in range(n,-1,-1)]
        return f'<path fill="{c}" d="M'+'L'.join(f'{p[0]:.1f} {p[1]:.1f}' for p in t+b)+'Z"/>'
    s=f'<g opacity="{op}"><path d="M{x} {y-14}V{y+pole}" stroke="#2b2f3d" stroke-width="{max(4,w*.028):.1f}" stroke-linecap="round"/>'
    s+=band(0,1,'#fff')+band(.1,.25,'#0f4fc0')+band(.75,.9,'#0f4fc0')
    r=h*.19
    for k in(0,1):
        P=[]
        for i in range(3):
            t=math.radians(-90+180*k+120*i);px=.5+r*math.cos(t)/w;P.append(f'{x+px*w:.1f} {y+h*.5+r*math.sin(t)+f(px):.1f}')
        s+=f'<path d="M{"L".join(P)}Z" fill="none" stroke="#0f4fc0" stroke-width="{w*.022:.1f}"/>'
    n=8 # soft fold shading
    s+=f'<path fill="#0b2a63" opacity=".10" d="M{x+w*.3:.1f} {y+f(.3):.1f}L{x+w*.52:.1f} {y+f(.52):.1f}L{x+w*.52:.1f} {y+h+f(.52):.1f}L{x+w*.3:.1f} {y+h+f(.3):.1f}Z"/>'
    return s+'</g>'
def man(x,y,s,c,k,arm):
    g=f'<g transform="translate({x:.0f} {y:.0f}) scale({s:.2f})" fill="{c}"><path d="M-62 260V70Q-60 34 -20 28L-14 14H14L20 28Q60 34 62 70V260Z"/><ellipse cy="-8" rx="25" ry="31"/>'
    if k==0:g+='<path d="M-24 -20Q-20 -42 0 -42T24 -20Z" fill="#0a1733"/>'
    if k==1:g+='<path d="M-46 -20Q0 -10 46 -20L45 -26Q30 -26 26 -30L23 -62Q0 -70 -23 -62L-26 -30Q-30 -26 -45 -26Z"/>'
    if k==2:g+='<path d="M-26 -14Q-28 -44 0 -44T26 -14L40 -10L24 -8Z"/>'
    if arm:g+=f'<path d="M{44*arm} 60L{70*arm} -10L{62*arm} -84" fill="none" stroke="{c}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>'
    return g+'</g>'
o.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMax slice"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#0b3f9e"/><stop offset=".55" stop-color="#4f8fe0"/><stop offset="1" stop-color="#ffd98a"/></linearGradient></defs><rect width="{W}" height="{H}" fill="url(#s)"/>')
o.append('<path fill="#3f74bf" opacity=".55" d="M0 610Q200 520 420 590T860 560T1260 585T1600 540V900H0Z"/>')
for x,y,w,p in[(90,430,120,0),(330,395,130,2),(610,420,120,1),(820,390,130,3),(1080,420,125,.5),(1330,400,130,2.4)]:o.append(flag(x,y,w,p,300,.92))
for i in range(23):o.append(man(i*72+random.randint(-10,10),640+random.randint(-14,14),.62,'#2f5a9f',i%4,0))
for x,y,w,p in[(20,300,210,1.2),(430,270,220,.2),(690,330,200,2.6),(960,265,225,1.6),(1290,300,215,.8)]:o.append(flag(x,y,w,p,480))
for i in range(17):o.append(man(i*100+random.randint(-12,12),700+random.randint(-14,14),.85,'#183a74',(i*3+1)%4,(-1 if i%6==2 else 1 if i%6==5 else 0)))
for i in range(12):o.append(man(i*146+random.randint(-14,14),785+random.randint(-10,16),1.12,'#0a1f47',(i*2+i//3)%4,(1 if i%5==1 else 0)))
open('scene.svg','w').write(''.join(o)+'</svg>')

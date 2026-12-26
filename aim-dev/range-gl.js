    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE PICTURE (WebGL2, on pool-gpu.js)
    // ═══════════════════════════════════════════════════════════════════
    //   bake     the hall's light, once: every lamp, its shadow through the height field, the neon, the dark corners
    //   depth    the hall's shape first, so what a wall hides is never shaded
    //   world    the hall under that light; the lamps' shine on floor and steel; the muzzle's flash
    //   board, mark, puff, cone, gun    targets, painted marks, smoke and holes, light in the air, your hands
    // The frame block: eye.w time · rt.w, up.w canvas px · fw.w focal px · flash xyz, strength · hall x0 y0 w h · floorUV world to light map
    // · gunO, gunR the gun's place (camera space) and turn, gunR.w its focal px · misc lamps, frame's light, the gun's light, dim · La RGL_LAMPS lamps and fires, the first's w how thick the air is · Mt materials
    // · Air how bright its fires burn now (0: a hall, none), the colour of its haze · Sun the light of its sky (rkSun; RGL_ROOF: under a roof); [6]: the colour of the light map's fourth number; [8] and on: by day (rkDay)
    const RGL_LAMPS = 40;
    // HI: 1 with high graphics, 0 with low (rglInit): what a shader leaves out then. EDGE: from how solid on a cut-out's pixel is there, for only smoothed edges can be half there.
    const RGL_HEAD = `#version 300 es
#define HI 1
#define EDGE(x) (HI==1?x:.5)
precision highp float;precision highp int;precision highp sampler2DArray;precision highp sampler2DShadow;
layout(std140) uniform Fr{mat4 M;vec4 eye,rt,up,fw,flash,hall,floorUV,gunO,gunR,misc;vec4 La[${RGL_LAMPS}];vec4 Mt[16];vec4 Air;vec4 Sun[21];};
`;
    // By day (Sun[0].w 2), for fragment shaders only: Direct3D cannot ask a depth picture anywhere else, and the whole context is lost over it. sunOf: a point as the sun sees it: where on its picture of the place, how far away. sunBy: how much of the sun gets there past what stands about (tSun), menBy: past people (tMen, a square of it each).
    const RGL_SUN = `uniform sampler2DShadow tSun,tMen;
vec3 sunOf(vec3 P){vec4 p=vec4(P,1);return vec3(dot(Sun[8],p),dot(Sun[9],p),dot(Sun[10],p)-Sun[12].y);}
float sunBy(vec3 q){vec2 m=abs(q.xy-.5);if(max(m.x,m.y)>.499)return 1.;float v=textureLod(tSun,q,0.);if(HI==1&&Sun[11].w>1.5){vec2 e=vec2(1.2,.5)*Sun[12].x;v=(v*2.+textureLod(tSun,q+vec3(e.x,e.y,0),0.)+textureLod(tSun,q+vec3(-e.y,e.x,0),0.)+textureLod(tSun,q+vec3(-e.x,-e.y,0),0.)+textureLod(tSun,q+vec3(e.y,-e.x,0),0.))/6.;}return v;}
float menBy(vec3 q){float v=1.;if(HI==1)for(int i=0;i<16;i++){if(i>=int(Sun[11].x))break;vec4 c=Sun[13+(i>>1)];vec2 m=(q.xy-((i&1)==0?c.xy:c.zw))*Sun[11].yz;if(max(abs(m.x),abs(m.y))<.49)v=min(v,textureLod(tMen,vec3((vec2(i&3,i>>2)+.5+m)*.25,q.z),0.));}return v;}
`;
    const RGL_FRAG = RGL_HEAD + `
uniform sampler2D tLight,tGrid,tSign;uniform sampler2DArray tMat,tBoard;out vec4 o;
` + RGL_SUN + `vec3 fin(vec3 c){vec2 v=gl_FragCoord.xy/vec2(rt.w,up.w)-.5;c*=misc.y*(1.-.5*smoothstep(.12,.55,dot(v,v)));vec3 x=max(c-.62,0.);c=min(c,.62)+.38*(1.-exp(-x/.38));
 return pow(c,vec3(.4545))+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;}
const vec3 FIRE=vec3(1.,.40,.11);
vec3 mapAt(vec2 p){vec4 l=textureLod(tLight,floorUV.xy+(p-hall.xy)*floorUV.zw,0.);l*=l*4.;return l.rgb+Sun[6].rgb*l.a*Air.x;}
vec3 lightAt(vec2 p){vec3 c=mapAt(p);if(Sun[0].w>1.5)c+=Sun[4].rgb*Sun[0].z*sunBy(sunOf(vec3(p,.03)));return c;}
vec3 haze(vec3 c,float d){return mix(c,Air.yzw,1.-exp(-d*La[0].w));}
`;
    const RGL_WORLD = RGL_HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in float m;layout(location=3) in vec2 l;layout(location=4) in vec2 t;invariant gl_Position;out vec3 P,N;out vec2 U,T;flat out float K;';
    const RGL_SRC = {
        bake: [RGL_WORLD + 'void main(){P=p;N=n;K=m;U=l;T=t;gl_Position=vec4(l*2.-1.,0,1);}', `in vec3 P,N;flat in float K;
float top(vec2 p){ivec2 z=textureSize(tGrid,0);return texelFetch(tGrid,clamp(ivec2((p-hall.xy)/hall.zw*vec2(z)),ivec2(0),z-1),0).r*4.;}
float clear(vec3 a,vec3 b){vec3 d=b-a;float n=clamp(ceil(length(d.xy)*8.),3.,70.);for(float i=0.;i<70.;i++){if(i>=n)break;vec3 q=a+d*((i+.6)/n);if(q.z>2.95)break;if(q.z<top(q.xy)-.03)return 0.;}return 1.;}
void main(){vec3 n=normalize(N),a=P+n*(n.z>.5?.02:.17),c=vec3(0);
 for(int i=0;i<int(misc.x);i++){vec3 l=La[i].xyz-P;float d2=dot(l,l);if(d2>130.)continue;vec3 u=l*inversesqrt(d2);float w=max(dot(n,u),0.)*smoothstep(.22,.66,u.z)/(1.+d2*.13);if(w<.002)continue;
  float v=0.;for(int k=0;k<7;k++){float g=float(k)*2.4;v+=clear(a,La[i].xyz+vec3(cos(g),sin(g),0.)*.36*sqrt((float(k)+.5)/7.));}c+=vec3(1.,.77,.52)*w*v*(4.1/7.)*misc.w;}
 for(int s=0;s<2;s++){vec3 t=vec3(s==0?hall.x+.16:hall.x+hall.z-.16,P.y,4.43),l=t-P;float d=length(l);c+=(s==0?vec3(1.,.13,.40):vec3(.08,.55,1.))*max(dot(n,l/d)*.85+.15,0.)/(1.+d*d*.09)*clear(a,t)*.85;}
 float q=0.;for(int k=0;k<10;k++){float g=.62832*float(k)+.3;vec2 e=vec2(cos(g),sin(g));float m=0.;for(int j=1;j<4;j++){float r=.13*float(j*j);m=max(m,(top(P.xy+n.xy*.17+e*r)-P.z-.02)/(r+.12));}q+=clamp(m,0.,1.6)/16.;}
 if(n.z<.5&&n.z>-.5)q+=.5*exp(-P.z*5.);c=c*(1.-.42*q)+vec3(.062,.052,.072)*(1.-.75*min(q,1.));o=vec4(sqrt(c/4.),1);}`],
        depth: [RGL_HEAD + 'layout(location=0) in vec3 p;invariant gl_Position;void main(){gl_Position=M*vec4(p,1);}', 'void main(){o=vec4(0);}'],
        world: [RGL_WORLD + 'void main(){P=p;N=n;K=m;U=l;T=t;gl_Position=M*vec4(p,1);}', `in vec3 P,N;in vec2 U,T;flat in float K;
void main(){int m=int(K+.5);vec4 t=Mt[m];vec3 a=texture(tMat,vec3(T,mod(t.w,16.))).rgb,l=texture(tLight,U).rgb;if(t.w>15.5){o=vec4(fin(t.rgb*misc.w),1);return;}
 a=a*a*t.rgb;l=l*l*4.*misc.w;vec3 V=eye.xyz-P;float d=length(V);V/=d;vec3 R=reflect(-V,N),c=a*l;float nv=max(dot(N,V),0.),g=m==0?.36:(m==3||m==4)?.42:m==11?.2:0.;
 if(HI==1&&g>0.&&R.z>.02){float s=(3.88-P.z)/R.z;vec2 q=P.xy+R.xy*s;float h=texture(tGrid,(q-hall.xy)/hall.zw).g;
  vec3 nn=vec3(0);vec2 y=(vec2(hall.x+.15,hall.x+hall.z-.15)-P.x)/R.x;if(y.x>0.)nn+=vec3(1.,.13,.40)*exp(-pow((P.z+R.z*y.x-4.43)*(m==0?.9:.7),2.));if(y.y>0.)nn+=vec3(.08,.55,1.)*exp(-pow((P.z+R.z*y.y-4.43)*(m==0?.9:.7),2.));
  c+=g*(.05+.75*pow(1.-nv,4.))*(vec3(1.,.8,.56)*h*1.5+nn*.8)*(.25+.75*min(dot(l,vec3(.5)),1.))*(.75+.5*texture(tMat,vec3(P.xy*.13,0.)).r);}
 vec3 f=flash.xyz-P;float d2=dot(f,f);c+=(a+.015)*vec3(1.,.66,.32)*flash.w*(max(dot(N,f*inversesqrt(d2)),0.)*.8+.2)/(1.+d2*.55);
 o=vec4(fin(haze(c,d)),1);}`],
        // A target: a board on a stake, hinged at the floor. a: x, y, facing, how far up; b: its foot, which board, how far down since hit, -; c: the hole (u, v), 1: a bullet's, 2: a knife's cut.
        board: [RGL_HEAD + `uniform sampler2D tLight;layout(location=0) in vec3 p;layout(location=3) in vec4 a;layout(location=4) in vec4 b;layout(location=5) in vec4 c;out vec2 T,Q;out vec3 P,L;flat out vec4 H;flat out float B;void main(){
 float u=p.x*.45,v=p.y*.9+.3,h=b.x+v,t=(1.-a.w)*1.5+b.z*1.35;vec3 f=vec3(sin(a.z),cos(a.z),0),r=vec3(f.y,-f.x,0);P=vec3(a.xy,0)-r*u+vec3(0,0,1)*h*cos(t)-f*h*sin(t);T=vec2(p.x*.5+.5,.5-p.y*.5);Q=vec2(u,v);B=b.y;H=c;
 vec3 l=textureLod(tLight,floorUV.xy+(a.xy+f.xy*.35-hall.xy)*floorUV.zw,0.).rgb;L=l*l*4.;gl_Position=M*vec4(P,1);}`,
            `in vec2 T,Q;in vec3 P,L;flat in vec4 H;flat in float B;void main(){vec4 s=texture(tBoard,vec3(T,B));float a=clamp((s.a-.5)/max(fwidth(s.a),.02)+.5,0.,1.);if(a<EDGE(.1))discard;vec3 c=s.rgb*s.rgb;if(!gl_FrontFacing)c=vec3(.30,.21,.12)*(.7+.3*s.g);
 if(H.z>1.5){vec2 q=Q-H.xy;float d=abs(dot(q,vec2(.42,.91))+.004*sin(q.x*70.)),e=smoothstep(.2,.14,length(q));c=mix(c,vec3(.62,.46,.28),e*smoothstep(.017,.007,d));c*=1.-e*smoothstep(.006,.002,d);}
 else if(H.z>.5){float d=length(Q-H.xy);c=mix(c,vec3(.62,.46,.28),smoothstep(.034,.024,d+.007*sin(atan(Q.y-H.y,Q.x-H.x)*9.)));c*=smoothstep(.007,.013,d);}
 vec3 f=flash.xyz-P;c=c*(L*.9*misc.w+.13)+c*vec3(1.,.66,.32)*flash.w*.8/(1.+dot(f,f)*.45);o=vec4(fin(haze(c,distance(eye.xyz,P))),a);}`],
        // Painted marks and the neon: p, (u, v, glow).
        mark: [RGL_HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec3 n;out vec3 P,T;void main(){P=p;T=n;gl_Position=M*vec4(p,1);}',
            'in vec3 P,T;void main(){vec4 s=texture(tSign,T.xy);float a=s.a*(T.z>.5?1.:.82);if(a<.01)discard;vec3 c=T.z>.5?s.rgb*s.rgb*1.7*misc.w:s.rgb*s.rgb*(lightAt(P.xy)*misc.w+.05)*.9;o=vec4(fin(haze(c,distance(eye.xyz,P)))*a,T.z>.5?a*.4:a);}'],
        // Smoke, sparks, splinters, holes. a: place, size; b: colour, how solid (0: light only); c: normal (0: faces you), shape 0 soft 1 flame 2 hole 3 chip 4 cut 5 splash, + its turn.
        puff: [RGL_HEAD + `layout(location=0) in vec3 p;layout(location=3) in vec4 a;layout(location=4) in vec4 b;layout(location=5) in vec4 c;out vec2 Q;flat out vec4 C;flat out float S,Z;void main(){Q=p.xy;C=b;S=floor(c.w);Z=fract(c.w);float t=Z*6.2832;vec2 q=mat2(cos(t),sin(t),-sin(t),cos(t))*p.xy*a.w;
 vec3 x=rt.xyz,y=up.xyz;if(dot(c.xyz,c.xyz)>.1){x=abs(c.z)>.9?vec3(1,0,0):normalize(cross(vec3(0,0,1),c.xyz));y=cross(c.xyz,x);}gl_Position=M*vec4(a.xyz+x*q.x+y*q.y,1);}`,
            `in vec2 Q;flat in vec4 C;flat in float S,Z;
// Blood: a blot with round lobes; 5: small, with drops thrown about it; 6: a pool.
float blot(float d){float a=atan(Q.y,Q.x),e=d*(1.+.15*sin(a*3.+Z*90.)+.10*sin(a*5.-Z*210.)+.06*sin(a*9.+Z*330.)+.03*sin(a*17.+Z*57.));if(S>5.5)return smoothstep(.80,.74,e);float k=smoothstep(.50,.43,e);
 for(int i=0;i<8;i++){float h=fract(sin(float(i)*12.99+Z*431.)*4375.85),b=6.2832*fract(h*7.77),s=.022+.07*fract(h*131.7)*fract(h*17.3);vec2 r=vec2(cos(b),sin(b)),w=Q-r*(.46+.46*fract(h*57.31));k=max(k,smoothstep(1.,.7,length(vec2(dot(w,r)*.5,w.y*r.x-w.x*r.y))/s));}return k;}
void main(){float d=length(Q),k=S<.5?pow(max(1.-d*d,0.),2.):S<1.5?pow(max(1.-d/(.34+.66*pow(abs(cos(atan(Q.y,Q.x)*2.5)),5.)),0.),.9):S<2.5?smoothstep(1.,.5,d+.16*sin(atan(Q.y,Q.x)*7.)):S<3.5?smoothstep(1.,.8,max(abs(Q.x)*2.4,abs(Q.y))):S<4.5?smoothstep(1.,.4,abs(Q.y)+abs(Q.x)*22.):blot(d);
 vec3 c=C.rgb;if(S>1.5&&S<2.5)c=mix(vec3(.012),c,smoothstep(.22,.42,d));o=vec4(pow(c,vec3(.4545))*k*(C.a>0.?C.a:1.),C.a*k);if(k<.004)discard;}`],
        // A scope's glass, on the screen itself: p its place there and where on the glass. Drawn twice: into the depth alone, so that only what lies inside it is drawn after; then its dark edge over that.
        eye: [RGL_HEAD + 'layout(location=0) in vec4 p;out vec2 Q;void main(){Q=p.zw;gl_Position=vec4(p.xy,1,1);}', 'in vec2 Q;void main(){float d=length(Q),a=smoothstep(.74,1.,d);o=vec4(vec3(.10,.13,.20)*smoothstep(.86,.97,d)*smoothstep(1.,.97,d)*smoothstep(-.2,.9,Q.y-Q.x*.6),a);}'],
        // The light under each lamp, as the dust shows it: a cone, brightest on edge-on passes, fading down.
        cone: [RGL_HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec3 n;out vec3 P,N;out float H;void main(){vec3 c=La[gl_InstanceID].xyz;P=c+p;N=n;H=-p.z/3.9;gl_Position=gl_InstanceID<int(misc.x)?M*vec4(P,1):vec4(2,2,2,1);}',
            'in vec3 P,N;in float H;void main(){float f=pow(abs(dot(normalize(N),normalize(eye.xyz-P))),1.8)*pow(1.-H,1.7)*smoothstep(.6,2.2,distance(eye.xyz,P));o=vec4(vec3(1.,.82,.58)*f*min(.13,La[0].w*10.)*misc.w,0);}'],
        // Your arms and the gun, in the camera's own space and in front of everything: a warm lamp over them, the neon either side. Pt: where each part of the
        // mesh is as your eyes have it (three rows each), then the three forearms: an arm's corners go with its hand, its forearm, or across the cuff with both; clock: the time on your wrist. shape: how open the left and the right hand are, where a mesh has both shapes. afar 1: a thing out in the world, not in your hands. lite 1: for an office PC; the same stuffs from a cheaper noise and less of it, without their grain. Cloth, moulding and metal are worked out here, from the stuff each corner says it is.
        gun: [RGL_HEAD + `layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in float m;layout(location=3) in vec4 t;layout(location=4) in vec3 c0;layout(location=5) in vec3 p2;layout(location=6) in vec3 n2;uniform vec4 Pt[33];uniform vec2 shape;uniform int afar;out vec3 P,N,Q,Dy;out vec2 T,W;flat out vec3 C;flat out int S;uniform sampler2D tLight;
void main(){float w=floor(t.z/256.)/32.;int i=int(mod(t.z,256.)/32.)*3;float o_=i==9?shape.x:i==15?shape.y:0.;vec3 n0=mix(n,n2,o_);vec4 q=vec4(mix(p,p2,o_),1),a=Pt[i],b=Pt[i+1],c=Pt[i+2];if(w>0.){a=mix(a,Pt[i+15],w);b=mix(b,Pt[i+16],w);c=mix(c,Pt[i+17],w);}
 S=int(mod(t.z,32.)+.5);N=normalize(vec3(dot(a.xyz,n0),dot(b.xyz,n0),dot(c.xyz,n0))+1e-9);P=vec3(dot(a,q),dot(b,q),dot(c,q));Q=c0;T=t.xy;W=vec2(mod(t.w,2.),floor(t.w*.5));
 C=pow(vec3(floor(m/65536.),mod(floor(m/256.),256.),mod(m,256.))/255.,vec3(2.2));gl_Position=afar==1?M*vec4(eye.xyz+rt.xyz*P.x+fw.xyz*P.y+up.xyz*P.z,1):vec4(P.x*2.*gunR.w/rt.w,P.z*2.*gunR.w/up.w,P.y*1.0202-.0404,P.y);
 Dy=vec3(0);if(Sun[0].w>1.5){vec3 at=afar==1?eye.xyz+rt.xyz*P.x+fw.xyz*P.y+up.xyz*P.z:eye.xyz;Dy=textureLod(tLight,floorUV.xy+(at.xy-hall.xy)*floorUV.zw,0.).rgb;Dy*=Dy*4.;}}`,
            `in vec3 P,N,Q,Dy;in vec2 T,W;flat in vec3 C;flat in int S;uniform int clock,afar,lite;
float h1(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float no(vec3 p){if(lite==1){vec3 a=sin(p*1.7+1.3*sin(p.yzx*1.13+vec3(1.,2.7,4.1)));return .5+.27*(a.x*a.y+a.z);}vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float digit(vec2 p,int d){int m=int[10](63,6,91,79,102,109,125,7,127,111)[d];float s=0.;vec2 q=abs(p-vec2(.5,1.));
 for(int i=0;i<7;i++)if((m>>i&1)==1){vec2 c=i==0?vec2(.5,1.9):i==1?vec2(.95,1.45):i==2?vec2(.95,.55):i==3?vec2(.5,.1):i==4?vec2(.05,.55):i==5?vec2(.05,1.45):vec2(.5,1.),a=abs(p-c);if(i==0||i==3||i==6)a=a.yx;s=max(s,smoothstep(.12,.07,a.x)*smoothstep(.42,.36,a.y));}return s;}
void main(){vec3 n=normalize(N),V=normalize(-P),at=eye.xyz+rt.xyz*P.x+fw.xyz*P.y+up.xyz*P.z;bool day=Sun[0].w>1.5;float lit=0.;if(day){vec3 q=sunOf(at+Sun[0].xyz*.05);lit=sunBy(q);if(afar==1&&lit>0.)lit*=menBy(q);}float k=day?clamp(dot(Dy,vec3(.5))+.5*lit,.2,1.2)*misc.w:afar==1?clamp(dot(lightAt(at.xy),vec3(.5)),.16,1.2)*misc.w:misc.z,ao=W.x,far=max(length(fwidth(T)),1e-4);
 if(S==8){vec2 u=T*2.-1.;float e=smoothstep(.72,1.02,max(abs(u.x),abs(u.y))),s=smoothstep(.10,.0,abs(u.x*.8+u.y*.6-.55+P.x*3.))+.6*smoothstep(.05,.0,abs(u.x*.8+u.y*.6-.28+P.x*3.));o=vec4(pow(C,vec3(.4545))*(.05+.10*e+.13*s)*min(k,1.),.05+.22*e);return;}
 if(S==7){o=vec4(fin(C*1.6),1);return;}
 // A scope's glass: T runs from its middle to its rim. You look into it, down a dark tube to the light at the far end, which moves as your eye does; over that what its coating throws back.
 if(S==15){vec3 a=dFdx(P),b=dFdy(P);vec2 s=dFdx(T),t=dFdy(T);float q=s.x*t.y-s.y*t.x,r=length(T);q=abs(q)<1e-12?1e-12:q;vec3 X=normalize((a*t.y-b*s.y)/q),Y=normalize((b*s.x-a*t.x)/q),Z=normalize(cross(X,Y));Z*=sign(dot(Z,V));vec2 w=vec2(dot(V,X),dot(V,Y))/max(dot(V,Z),.22);
  vec3 u=day?vec3(rt.z,fw.z,up.z):vec3(0,0,1),R=reflect(-V,n);float h=dot(R,u),d1=length(T-w*.5),d2=length(T-w*1.5),nv=max(dot(n,V),0.),g=1.-nv;vec3 sky=(day?mix(vec3(.30,.26,.20),mix(vec3(.95,.92,.86),vec3(.42,.62,.95),smoothstep(.05,.7,h)),smoothstep(-.12,.10,h)):vec3(1.,.82,.60)*(.10+.9*smoothstep(.55,.85,h))+.05)*k;
  vec3 c=vec3(.004,.005,.008)+vec3(.030,.032,.040)*k*smoothstep(.99,.80,d1)*smoothstep(.58,.78,d1)+mix(vec3(.20,.17,.13),day?vec3(.58,.72,.95):vec3(.52,.44,.34),smoothstep(-.22,.20,T.y-w.y*1.5))*k*.42*smoothstep(.46,.20,d2);
  vec3 tint=mix(C*1.5,vec3(.10,.62,.40),smoothstep(.15,.85,r*.6+.5*dot(T,vec2(.5,-.7))));c+=sky*tint*(.24+.9*g*g*g);
  float m=atan(T.y,T.x);c+=sky*(smoothstep(.10,.0,abs(r-.80))*smoothstep(1.1,.2,abs(m-2.2))*.55+smoothstep(.07,.0,abs(length(T+w*.12)-.52))*smoothstep(.8,.1,abs(m+.9))*.30*tint*2.);
  if(day){vec3 l=vec3(dot(Sun[0].xyz,rt.xyz),dot(Sun[0].xyz,fw.xyz),dot(Sun[0].xyz,up.xyz));c+=Sun[1].rgb*lit*pow(max(dot(R,l),0.),90.)*1.6;}
  c*=1.-.85*smoothstep(.90,1.,r);if(afar==1)c=haze(c,length(P));o=vec4(fin(c),1);return;}
 if(S==10){vec2 u=vec2((1.-T.x)*5.5-.38,T.y*7.-2.7);float s=0.;for(int i=0;i<4;i++){vec2 a=vec2((u.x-float(i)*1.12-(i>1?.42:0.))/.82,u.y);if(a.x>-.1&&a.x<1.1&&a.y>-.1&&a.y<2.1)s=max(s,digit(a,clock/(i==0?1000:i==1?100:i==2?10:1)%10));}
  s=max(s,smoothstep(.16,.09,length(vec2(u.x-2.24,abs(u.y-1.)-.4))));s=max(s,smoothstep(.12,.07,abs(u.y+1.1))*step(0.,u.x)*step(u.x,3.1)*.6);s=max(s,smoothstep(.09,.04,abs(u.y-3.1))*step(0.,u.x)*step(u.x,4.6)*.4);o=vec4(fin(C*(.03+.62*s)*min(k,1.)*(.9+.1*sin(T.x*240.))),1);return;}
 vec3 c=C;float gl=.05,ex=24.,fz=0.,hi=0.,fine=lite==1?0.:smoothstep(.06,.02,far),mid=smoothstep(.35,.1,far),big=lite==0&&(S<2||S==4)?no(Q*38.):.5;bool metal=S==1;
 if(S==5){vec3 q=Q*vec3(21.,15.,30.)+3.,tan_=vec3(.225,.180,.105),olive=vec3(.115,.128,.062),brown=vec3(.075,.052,.032),dark=vec3(.045,.058,.032),light=vec3(.36,.31,.21);
  if(lite==1){q*=1.7;float a=no(q),b=no(q*1.3+11.),d=no(q.yzx*1.6+5.);c=mix(tan_,olive,smoothstep(0.440,0.640,a));c=mix(c,brown,smoothstep(0.590,0.650,b));c=mix(c,dark,smoothstep(0.770,0.830,d));c=mix(c,light,smoothstep(0.260,0.220,a*.6+d*.4));}
  else{float r=no(q*3.1),a=no(q)+.35*r,b=no(q*1.25+11.)+.4*r,d=no(q*1.1+27.)+.45*(1.-r),g=no(q*vec3(2.1,1.3,3.)+41.)+.3*r;c=mix(tan_,olive,smoothstep(.52,.86,a));c=mix(c,brown,smoothstep(.80,.84,b));c=mix(c,dark,smoothstep(.86,.90,d));c=mix(c,light,smoothstep(.90,.94,g));}
  vec2 w=T*6.2832;hi=(sin(w.x*14.)*sin(w.y*14.)*.00006*fine)+(max(smoothstep(.9,1.,cos(w.x*2.)),smoothstep(.9,1.,cos(w.y*2.)))*.00010*mid)+(lite==1?0.:.0014*no(Q*vec3(75.,60.,75.)));c*=.88+.24*(.5+.5*sin(w.x*14.)*sin(w.y*14.)*fine);fz=.35;gl=.018;ex=8.;}
 else if(S==2){vec2 w=T*6.2832;float a=sin(w.x*9.+sin(w.y*9.)*.6)*cos(w.y*9.);hi=.00011*a*fine+(lite==1?0.:.0006*no(Q*150.));c*=.80+.40*(.5+.5*a*fine);fz=.45;gl=.02;ex=8.;}
 else if(S==3){float g=no(Q*420.);hi=.0005*g*mid;c*=.8+.5*g*mid;gl=.10;ex=16.;}
 else if(S==4){if(fine>0.)hi=.00010*no(Q*1500.)*fine;gl=.14;ex=26.;c*=.85+.3*big;c=mix(c,vec3(.085,.08,.072),smoothstep(.62,.9,big)*.3);}
 else if(S==6){float r=sin(T.y*6.2832*4.5);hi=.00022*r*mid;c*=.72+.45*(.5+.5*r*mid)*(.8+.4*sin(T.x*40.)*fine);fz=.2;gl=.02;ex=8.;}
 else if(S==11){float g=no(Q*210.),r=no(Q*620.);hi=.00007*r*mid;gl=.16;ex=30.;c*=.82+.32*no(Q*60.);float bare=smoothstep(.745,.80,g*.72+.34*no(Q*47.));c=mix(c,vec3(.105,.105,.095)*(.6+.7*r),bare);gl+=.3*bare;c=mix(c,vec3(.10,.085,.06),smoothstep(.55,.85,no(Q*vec3(90.,90.,70.)+5.))*.30);}
 else if(S==14){vec3 q=vec3(Q.x+Q.y*.62+Q.z*.78,Q.y*.78-Q.z*.62,Q.x*.7-Q.y*.5+Q.z*.4);float g=smoothstep(.25,.8,no(q*900.));hi=.00030*g*mid;c*=.7+.55*g*mid;gl=.07;ex=14.;}
 else if(S>11){float q=no(vec3(Q.y*620.+4.*no(Q*90.),Q.z*70.+Q.y*120.,Q.x*300.));c*=.45+.95*q;gl=.13;ex=22.;if(S==12){vec2 w=abs(fract(vec2(T.x+T.y*.42,T.x-T.y*.42)*8.)-.5)*2.;float d=min(w.x,w.y);hi=.00026*d*mid;c*=mix(1.,.42+.95*d,mid);gl=.09;}}
 else if(S==9){c=vec3(.0015);gl=.004;}
 else if(!metal){if(fine>0.)hi=.00006*no(Q*1700.)*fine;gl=.10;ex=30.;c*=.9+.2*big;}
 // Handled edges are bare: brighter, in patches.
 float wear=W.y>0.?lite==1?.5:smoothstep(.30,.72,no(Q*130.)*.65+big*.45):0.;if(metal){c=mix(c*(.86+.28*big),vec3(.34,.34,.36),wear*.75);if(lite==0)c*=.9+.2*no(Q*vec3(500.,40.,500.));}else if(S==0||S==4)c=mix(c,c*1.7+.012,wear*.8);
 if(hi!=0.&&lite==0){vec3 a=dFdx(P),b=dFdy(P),r=cross(b,n),s=cross(n,a);float d=dot(a,r);n=normalize(abs(d)*n-sign(d)*(dFdx(hi)*r+dFdy(hi)*s));}
 vec3 R=reflect(-V,n);float nv=max(dot(n,V),0.),g1=1.-nv,F=g1*g1*g1*g1,xl=max(-R.x,0.),xr=max(R.x,0.),up_=n.z*.5+.5,open=ao*ao;bool town=Air.x>0.;
 vec3 key=vec3(1.,.82,.60)*k,pink=Sun[7].rgb*.30,cyan=(town?vec3(1.,.46,.16)*Air.x:vec3(.14,.58,1.))*.30,L=normalize(vec3(-.35,-.35,1.));
 vec3 l=key*(max(dot(n,L),0.)*.92*mix(open,1.,.25)+(.13*up_+.24*max(-n.y,0.))*ao)+(pink*max(-n.x,0.)+cyan*max(n.x,0.)+.045)*ao;
 float st=smoothstep(.62,.80,R.z)*smoothstep(1.,.86,R.z)*smoothstep(.75,.2,abs(R.x));vec3 e=(key*st*1.5+pink*xl*xl*xl*1.6+cyan*xr*xr*xr*1.6+vec3(.05,.045,.06)*(R.z*.5+.5))*ao;
 if(day){vec3 d=Sun[0].xyz;L=vec3(dot(d,rt.xyz),dot(d,fw.xyz),dot(d,up.xyz));key=Sun[1].rgb*lit*misc.w;vec3 s=max(Dy,vec3(.035))*misc.w,u=vec3(rt.z,fw.z,up.z);float z=dot(n,u);
  l=key*max(dot(n,L),0.)*mix(open,1.,.4)+(s*(.62+.38*z)+(s*.5+key*.5)*vec3(.34,.30,.25)*(.5-.5*z))*ao;float w=dot(R,u);e=(s*mix(vec3(1.25,1.12,1.),vec3(.75,.92,1.2),smoothstep(-.05,.5,w))*smoothstep(-.35,.12,w)*(.75+1.1*st)+(s+key*.5)*.16)*ao;}
 float sp=pow(max(dot(n,normalize(L+V)),0.),ex)*open;
 c=metal?c*(l*.6+e*2.4)+F*e*.6+(c+.03)*key*sp*1.1:c*l*1.25+e*(gl*.7+.5*gl*F*4.)+key*sp*gl*1.4+fz*c*g1*g1*sqrt(g1)*(l+.04);
 // Your own muzzle's flash stands before it; one further off (a blast) comes from where it is, and fades on the way.
 vec3 g=flash.xyz-eye.xyz;float d2=dot(g,g);vec3 f=(d2<2.5?vec3(0,.75,-.02):vec3(dot(g,rt.xyz),dot(g,fw.xyz),dot(g,up.xyz)))-P;if(afar==1)c=haze(c,length(P));if(flash.w>0.)c+=(C+.04)*vec3(1.,.64,.30)*flash.w*.5*1.55/(1.+.55*(afar==1?dot(f,f):d2))*max(dot(n,normalize(f)),0.)*ao;o=vec4(fin(c),1);}`]
    };
    const RGL_UNITS = ['tLight', 'tGrid', 'tSign', 'tMat', 'tBoard', 'tSun', 'tMen'], RGL_BOARDS = 40, RGL_PUFFS = 400, RGL_THINGS = 28, RGL_TILES = 14, RGL_AIR = [0, 0.020, 0.016, 0.026], RGL_ROOF = [[0, 0, 0, 0], [0, 0, 0, 0], [0.062, 0.052, 0.072, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [1, 0.40, 0.11, 0], [1, 0.22, 0.48, 0]];

    function rglInit(G) {
        const gl = G.gl; ['zoo', 'body', 'squad', 'places', 'town', 'spots', 'hall', 'day'].forEach(k => { delete G[k]; });    // the chip was reset: nothing of it is left
        if (G.low && !gl.plain) { const f = gl.shaderSource; gl.plain = true; gl.shaderSource = (o, s) => f.call(gl, o, s.replace('#define HI 1', '#define HI 0')); }
        gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');    // for the daylight; asked here, where nothing is under way: later it waits for all of that
        pglPrograms(G, RGL_SRC, RGL_FRAG, 16 + 10 * 4 + RGL_LAMPS * 4 + 16 * 4 + 4 + 21 * 4, RGL_UNITS, ['Pt', 'clock', 'shape', 'afar', 'lite']);
        G.arms = {}; G.want = G.at = ''; G.todo = []; G.boards = gl.createBuffer(); G.puffs = gl.createBuffer(); G.bd = new Float32Array(RGL_BOARDS * 12); G.pf = new Float32Array(RGL_PUFFS * 12);
        ['tSun', 'tMen'].forEach(n => rglDepth(G, n, 1));
        const quad = pglQuad(1, 1); pglMesh(G, 'board', quad); pglMesh(G, 'puff', quad);
        [['board', G.boards, G.bd], ['puff', G.puffs, G.pf]].forEach(([n, b, d]) => { gl.bindVertexArray(G.mesh[n].vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d.byteLength, gl.DYNAMIC_DRAW); [3, 4, 5].forEach((l, i) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(l, 1); }); });
        const cone = [], rings = [[0.3, 0], [0.9, -1.2], [2.1, -3.6]].map(([r, z]) => Array.from({ length: 25 }, (_, i) => { const a = i / 24 * 6.2832; return [[r * Math.cos(a), r * Math.sin(a), z], [Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0.43]]; })); pglGrid(cone, rings, 0); pglMesh(G, 'cone', cone);
        // Made once, a piece a frame: what things are made of, the boards, the signs.
        const layers = (unit, n, w, h) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture()); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 10, gl.RGBA8, w, h, n); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); rglSharp(G, gl.TEXTURE_2D_ARRAY, 6); }, fill = (unit, list) => { gl.activeTexture(gl.TEXTURE0 + unit); list.forEach((cv, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, cv.width, cv.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, cv)); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); rglHalf(G, gl.TEXTURE_2D_ARRAY); };
        layers(3, 5, RG_TILE, RG_TILE); layers(4, RG_DUMMY.length, 512, 1024); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.CLAMP_TO_EDGE));
        G.todo.push(mk => fill(3, rgSurfaces(mk)), mk => fill(4, rgBoards(mk)), mk => pglTex(G, 'tSign', 1, () => rgSigns(mk), false, true));
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, RG_ATLAS, RG_ATLAS); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        G.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    // How sharp a surface stays at a slant; with low graphics it does not, and only from its half-size copy on is a picture looked at, which the chip reads far quicker.
    const rglSharp = (G, kind, n) => { if (G.aniso) G.gl.texParameterf(kind, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, G.low ? 1 : n); }, rglHalf = (G, kind) => { if (G.low) G.gl.texParameteri(kind, G.gl.TEXTURE_BASE_LEVEL, 1); };
    // A picture of how far away things are, n px wide, on its unit, asked by comparing. 1 px, all of it far: no shadow at all, for a sampler must have something to ask.
    function rglDepth(G, unit, n) {
        const gl = G.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + G.units.indexOf(unit)); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT16, n, n, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT, n === 1 ? new Uint16Array([65535]) : null);
        [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v)); return t;
    }
    // Another place to stand in: its mesh, then its light in strips, a strip a frame. A world may bring its own builder (build, marks), and that its own
    // programs: bakes its light, look and decals draw it, sky what is behind it; solid and glow draw more, before and among the see-through; air(t): Air; sun: Sun. A place of range-place.js: by its card.
    function rglLoad(G, w, id) {
        if (G.want === id) return;
        const gl = G.gl, q = G.places && G.places[id], P = q ? q.P : {}; let B;
        G.want = id; G.todo = G.todo.filter(f => !f.hall);
        const add = f => { f.hall = true; G.todo.push(f); };
        add(() => {
            B = (P.build || w.build || rgBuild)(w); G.hall = B; G.at = ''; if (q) q.enter();
            rglMesh(G, 'world', B.out, [[0, 3], [1, 3], [2, 1], [3, 2], [4, 2]]); rglMesh(G, 'bake', B.bake, [[0, 3], [1, 3], [2, 1], [3, 2]]); pglMesh(G, 'mark', (P.marks || w.marks || rgMarks)(w));
            gl.activeTexture(gl.TEXTURE1); if (!G.tex.tGrid) { G.tex.tGrid = gl.createTexture(); } gl.bindTexture(gl.TEXTURE_2D, G.tex.tGrid); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, B.gw, B.gh, 0, gl.RG, gl.UNSIGNED_BYTE, B.grid); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
        });
        const strips = q || w.build ? RGL_TILES : RGL_TILES + 10;    // a hall's light has more of them: they are large
        for (let i = 0; i < strips; i++) add(() => {
            if (B.light) { B.light(G, i, strips); if (i === strips - 1) G.at = id; return; }
            rglBlock(G, null, B, 1, 1);
            gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo); gl.viewport(0, 0, RG_ATLAS, RG_ATLAS); gl.enable(gl.SCISSOR_TEST); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.colorMask(true, true, true, true);
            const h = Math.ceil(Math.min(RG_ATLAS, B.used) / strips); gl.scissor(0, i * h, RG_ATLAS, h); gl.useProgram(G.prog[B.bakes || 'bake'].p); gl.bindVertexArray(G.mesh.bake.vao); gl.drawArrays(gl.TRIANGLES, 0, G.mesh.bake.n);
            gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); if (i === strips - 1) G.at = id;
        });
    }
    function rglMesh(G, name, verts, attrs) {
        const gl = G.gl, m = G.mesh[name] || (G.mesh[name] = { vao: gl.createVertexArray(), vbo: gl.createBuffer() }), size = attrs.reduce((s, a) => s + a[1], 0);
        gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
        let at = 0; attrs.forEach(([l, n]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, size * 4, at * 4); at += n; });
        gl.bindVertexArray(null); m.n = verts.length / size;
    }
    // f, with whatever it models made of fewer faces if the graphics are low.
    const rglLean = (G, f) => { rgClay.low = !!G.low; try { return f(); } finally { rgClay.low = false; } };
    // The guns asked for, and the knife, each made once, a step a frame: call it as soon as you know them. One that cannot be made is told once and left out ('bad').
    function rglArms(G, list) {
        if (list.every(k => G.arms[k])) return; const gl = G.gl;
        list.concat('knife').forEach(k => { if (G.arms[k]) return; G.arms[k] = 'due'; const fail = e => { if (G.arms[k] !== 'bad') console.warn('Range: no ' + k + ' to hold.', e); G.arms[k] = 'bad'; }; let list = []; try { list = rgGunSteps(k, m => { rglMesh(G, k, m.all, [[0, 3], [1, 3], [2, 1], [3, 4], [4, 3]].concat(m.wide > 14 ? [[5, 3], [6, 3]] : [])); const M = G.mesh[k]; gl.bindVertexArray(M.vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.at, gl.STATIC_DRAW); gl.bindVertexArray(null); M.n = m.at.length; M.clear = m.clear; M.load = m.load; M.body = m.body || m.load; M.mid = m.mid; M.limbs = m.limbs; }); } catch (e) { fail(e); } G.todo.push(...list.map(f => () => { if (G.arms[k] !== 'bad') try { rglLean(G, f); } catch (e) { fail(e); } })); });
    }
    // Where the parts of a gun are: at rest, or part i moved by [x, y, z] and turned by [a, b, c] about its middle, in the order the gun itself turns. null: out of sight.
    const rglStill = () => { const P = new Float32Array(132); for (let i = 0; i < 8; i++) if (i !== 4 && i !== 7) P[i * 12] = P[i * 12 + 5] = P[i * 12 + 10] = 1; return P; };
    function rglPart(P, i, q, o = [0, 0, 0]) {
        if (!q) { P.fill(0, i * 12, i * 12 + 12); return; }
        const m = rglTurn(q[3], q[4], q[5]); for (let k = 0; k < 3; k++) { const l = k * 3; P.set([m[l], m[l + 1], m[l + 2], o[k] + q[k] - m[l] * o[0] - m[l + 1] * o[1] - m[l + 2] * o[2]], i * 12 + k * 4); }
    }
    // Turned about x, then z, then y, as the shader's turn() does it: 9 numbers, by rows.
    function rglTurn(a = 0, b = 0, c = 0) { const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c); return [cb * cc, -sb * ca * cc - sa * sc, sb * sa * cc - ca * sc, sb, cb * ca, -cb * sa, cb * sc, -sb * ca * sc + sa * cc, sb * sa * sc + ca * cc]; }
    // Turned by a about the direction x: 9 numbers, by rows. A part's own turn, as those 9; m · v.
    function rglAxis(x, a) { const s = Math.sin(a), k = Math.cos(a), q = 1 - k; return [k + x[0] * x[0] * q, x[0] * x[1] * q - x[2] * s, x[0] * x[2] * q + x[1] * s, x[1] * x[0] * q + x[2] * s, k + x[1] * x[1] * q, x[1] * x[2] * q - x[0] * s, x[2] * x[0] * q - x[1] * s, x[2] * x[1] * q + x[0] * s, k + x[2] * x[2] * q]; }
    const rglHeld = (P, i) => [0, 1, 2, 4, 5, 6, 8, 9, 10].map(j => P[i * 12 + j]), rglMul = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]], rglBack = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
    const RGL_STILL = rglStill();
    // The turn that lays an arm's hand (its y and z) along those two.
    function rglLay(l, y, z) { const a = [rgTurn(l.y, l.z), l.y, l.z], b = [rgTurn(y, z), y, z]; return [0, 1, 2].flatMap(r => [0, 1, 2].map(c => b[0][r] * a[0][c] + b[1][r] * a[1][c] + b[2][r] * a[2][c])); }
    // An arm put where it is told: its wrist at w, its fingers along y, the back of its hand towards z.
    function rglPose(P, M, i, w, y, z) { const l = M && M.limbs && M.limbs.find(l => l.part === i); if (!l) return; y = rgOne(y); z = rgOne(rgAdd(z, y, -rgDot3(z, y))); const m = rglLay(l, y, z), d = rglMul(m, l.w); for (let k = 0; k < 3; k++) P.set([m[k * 3], m[k * 3 + 1], m[k * 3 + 2], w[k] - d[k]], i * 12 + k * 4); }
    // One arm on its way to another's place, s 0–1: from its own rest to where the other's wrist is, its hand turned as that one's; there the other takes over unseen. dip: how far it swings out.
    function rglPass(P, M, i, j, s, dip = [0, 0, 0]) {
        const L = M && M.limbs, a = L && L.find(l => l.part === i), b = L && L.find(l => l.part === j); if (!a || !b) return;
        const R = rglHeld(P, j), T = rglLay(a, rglMul(R, b.y), rglMul(R, b.z)), to = rglMul(R, b.w).map((v, k) => v + P[j * 12 + k * 4 + 3]);
        const turn = Math.acos(Math.max(-1, Math.min(1, (T[0] + T[4] + T[8] - 1) / 2))), m = rglAxis(rgOne([T[7] - T[5], T[2] - T[6], T[3] - T[1]]), turn * s), w = a.w.map((v, k) => v + (to[k] - v) * s + dip[k] * Math.sin(Math.PI * s)), d = rglMul(m, a.w);
        for (let k = 0; k < 3; k++) P.set([m[k * 3], m[k * 3 + 1], m[k * 3 + 2], w[k] - d[k]], i * 12 + k * 4); P.loose = s;
    }
    // Two placings (12 numbers, as a part's) one after the other; one undone.
    const rglJoin = (a, b) => [0, 4, 8].flatMap(i => [0, 1, 2, 3].map(j => a[i] * b[j] + a[i + 1] * b[4 + j] + a[i + 2] * b[8 + j] + (j === 3 ? a[i + 3] : 0))), rglUndo = a => [0, 1, 2].flatMap(j => [a[j], a[4 + j], a[8 + j], -(a[j] * a[3] + a[4 + j] * a[7] + a[8 + j] * a[11])]);
    // A part that lets go of the gun: s of what the gun is doing (pose) is undone for it, and it goes off by that much, as your eyes see it.
    function rglFree(P, i, pose, s, off) { const n = rglTurn(...pose.slice(3)), m = rglTurn(...pose.slice(3).map(v => v * (1 - s))), t = rglBack(n, off.map((v, k) => v - pose[k] * s)), c = [0, 1, 2].map(k => rglBack(n, [m[k], m[3 + k], m[6 + k]])); for (let k = 0; k < 3; k++) P.set([c[0][k], c[1][k], c[2][k], t[k]], i * 12 + k * 4); P.loose = s; }
    // Where each forearm comes from (in your eyes' own space, far behind the elbow: low, to its side, near you) and how far its wrist may bend: the left arm as it holds,
    // the arm that loads, the right one.
    const RGL_ELBOW = { 3: [[-0.40, 0.09, -0.40], 0.42], 4: [[-0.40, 0.09, -0.40], 0.58], 5: [[0.38, -0.24, -0.50], 0.58] };    // P.loose, 0–1: the holding arm is on its way, and may bend as the loading one
    // The forearms, once the hands are where they are: each points at its hand from there, bent at the wrist by no more than that, and turns with the hand otherwise.
    function rglReach(P, M, g) {
        const G = rglTurn(...g.r);
        (M.limbs || []).forEach(l => {
            const h = l.part * 12, f = h + 60, R = rglHeld(P, l.part), T = [P[h + 3], P[h + 7], P[h + 11]]; if (!R[0] && !R[1] && !R[2]) { P.fill(0, f, f + 12); return; }
            const F = l.from, [rest, most] = RGL_ELBOW[l.part] || [null, 0.6], E = F ? F[0].map((v, i) => v + (F[1][i] - v) * (g.up || 0)) : rest, w = rgAdd(rglMul(R, l.w), T), y = rglMul(R, l.y), line = rglMul(R, l.line), hub = rgAdd(rglMul(R, l.hub), T), lim = l.elbow ? 0.58 : l.part === 3 ? most + (0.58 - most) * (P.loose || 0) : most, d = rgOne(l.elbow ? rgAdd(w, l.elbow, -1) : rglBack(G, rgAdd(rgAdd(rglMul(G, w), g.o), E, -1)));
            // No further off the line from the wrist to the middle knuckle than it goes; then the turn that lays the arm there.
            const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, rgDot3(a, b)))), to = ang(line, d) > lim ? rglMul(rglAxis(rgOne(rgTurn(line, d)), lim), line) : d, B = rglAxis(rgOne(rgTurn(y, to)), ang(y, to));
            for (let i = 0; i < 3; i++) { const r = [0, 1, 2].map(j => B[i * 3] * R[j] + B[i * 3 + 1] * R[3 + j] + B[i * 3 + 2] * R[6 + j]); P.set([...r, hub[i] - rgDot3(r, l.hub)], f + i * 4); }
        });
        return P;
    }
    // The same as your eyes have it: every part, its gun's own turn and place included, so that the shader need not work that out for each corner.
    const RGL_SEEN = new Float32Array(132), RGL_THING = new Float32Array(132);    // used again each time: a new one for every picture is rubbish somebody has to clear away
    function rglSeen(P, g) { const G = rglTurn(...g.r), F = RGL_SEEN; for (let i = 0; i < 132; i += 12) for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) F[i + r * 4 + c] = G[r * 3] * P[i + c] + G[r * 3 + 1] * P[i + 4 + c] + G[r * 3 + 2] * P[i + 8 + c] + (c === 3 ? g.o[r] : 0); return F; }
    // The frame block. cam: { eye, yaw, pitch, roll, spin, focal (px), flash, gun: { o, r, focal, light, parts }, dim }; spin: [x, y, a], all of it turned by a about a level axis: head over heels.
    function rglBlock(G, cam, B, cw, ch, k = 1) {
        const D = G.data, gl = G.gl, put = (i, v) => D.set(v, 16 + i * 4);
        if (cam) {
            const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), cr = Math.cos(cam.roll || 0), sr = Math.sin(cam.roll || 0), r0 = [cy, -sy, 0], u0 = [-sy * sp, -cy * sp, cp], [ax, ay, turn] = cam.spin || [0, 0, 0], ct = Math.cos(turn), st = Math.sin(turn), over = v => { const q = (v[0] * ax + v[1] * ay) * (1 - ct); return turn ? [v[0] * ct + ay * v[2] * st + ax * q, v[1] * ct - ax * v[2] * st + ay * q, v[2] * ct + (ax * v[1] - ay * v[0]) * st] : v; }, f = over([sy * cp, cy * cp, sp]), r = over(r0.map((v, i) => v * cr + u0[i] * sr)), u = over(u0.map((v, i) => v * cr - r0[i] * sr)), F = cam.focal * k, a = 2 * F / cw, b = 2 * F / ch, n = B.near, z = B.reach, c = (z + n) / (z - n), d = -2 * z * n / (z - n), dot = v => v[0] * cam.eye[0] + v[1] * cam.eye[1] + v[2] * cam.eye[2];
            for (let i = 0; i < 3; i++) D.set([r[i] * a, u[i] * b, f[i] * c, f[i]], i * 4);
            D.set([-dot(r) * a, -dot(u) * b, -dot(f) * c + d, -dot(f)], 12);
            put(0, [...cam.eye, cam.time || 0]); put(1, [...r, cw]); put(2, [...u, ch]); put(3, [...f, F]); put(4, cam.flash || [0, 0, -9, 0]);
            const g = cam.gun; if (g) { put(7, [...g.o, g.slide || 0]); put(8, [...g.r, g.focal * k]); }
        }
        put(5, B.box); put(6, B.floor); put(9, [B.lamps.length, 1.08, cam && cam.gun ? cam.gun.light : 1, cam && cam.dim !== undefined ? cam.dim : cam ? 1 : B.strong || 1]);
        B.lamps.forEach((l, i) => put(10 + i, [...l, i ? 0 : B.haze]));
        (B.fires || []).forEach((l, i) => put(10 + B.lamps.length + i, l)); put(26 + RGL_LAMPS, B.air ? B.air(cam) : RGL_AIR); (B.sun || RGL_ROOF).forEach((v, i) => put(27 + RGL_LAMPS + i, v));
        if (B.glows) B.glows.forEach((v, i) => put(10 + RGL_LAMPS + i, v)); else RG_MAT.forEach(([hex, t], i) => put(10 + RGL_LAMPS + i, [...pglRgb(hex).map(v => v * (t > 15 ? (i === 8 ? 2.4 : 1.7) : 1)), t]));
        gl.bindBuffer(gl.UNIFORM_BUFFER, G.ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, D); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, G.ubo);
    }

    // Draws a frame. true: drawn; false: still being made, call again; null: cannot (no picture without WebGL2).
    // view: { W, H, dpr, late, makeCanvas, bodies: draws them }; boards, puffs: rows of 12 numbers, as their programs read them. cam.port: only this
    // square of it (x, y, side) is looked at, through a scope.
    function rglDraw(G, view, cam, boards, puffs, gun) {
        if (!G || G.lost || G.bad) return null;
        // Hands that cannot be shown are left out; those still being made hold only the first picture, never a game under way.
        const gl = G.gl; if (gun) { rglArms(G, [gun]); if (!G.mesh[gun] && (G.shown || G.arms[gun] === 'bad')) gun = ''; }
        if (!pglReady(G)) { if (G.todo.length && !G.todo[0].hall && !G.todo[0].paint) rglStep(G, view); return G.bad ? null : false; }
        // As many steps as go into view.spare ms, one at least; into 9 while there is no place to see yet; two that paint at most (over Remote Desktop there are only 32 pictures a second).
        if (G.todo.length) { const t = performance.now(), most = G.at !== G.want || !G.at ? Math.max(9, view.spare) : view.spare; let f, n = 0; do { f = G.todo[0]; if (f.paint) n++; rglStep(G, view); } while (n < 2 && G.todo.length && G.todo[0] !== f && !G.bad && performance.now() - t < most); }
        if (G.at !== G.want || !G.at || G.bad || (gun && !G.mesh[gun])) return G.bad ? null : false;
        const [cw, ch, timed] = pglFit(G, view.W, view.H, view.dpr, view.late), k = cw / view.W, use = (p, m) => { gl.useProgram(G.prog[p].p); gl.bindVertexArray(G.mesh[m].vao); }, tris = m => gl.drawArrays(gl.TRIANGLES, 0, G.mesh[m].n);
        if (G.hall.aim) G.hall.aim(G, view); rglBlock(G, cam, G.hall, cw, ch, k); if (G.hall.cast) G.hall.cast(G, (cam.things || []).concat(cam.unseen || []));
        gl.bindBuffer(gl.ARRAY_BUFFER, G.boards); boards.slice(0, RGL_BOARDS).forEach((b, i) => G.bd.set(b, i * 12)); gl.bufferSubData(gl.ARRAY_BUFFER, 0, G.bd);
        gl.bindBuffer(gl.ARRAY_BUFFER, G.puffs); puffs.slice(-RGL_PUFFS).forEach((b, i) => G.pf.set(b, i * 12)); gl.bufferSubData(gl.ARRAY_BUFFER, 0, G.pf);
        gl.viewport(0, 0, cw, ch); gl.colorMask(true, true, true, true); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        // All of the place as cam has it. port: only that square of it; twice: once more in the same picture, through the rifle's glass.
        const cut = p => { gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.max(0, p[0]), Math.max(0, ch - p[1] - p[2]), p[2], p[2]); }, scene = (cam, port, twice) => {
        if (port && !twice) cut(port);
        gl.colorMask(true, true, true, false); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND);
        // By day its depth a hair further off than the surface itself: an Intel chip rounds the two differently now and then, and then leaves out a whole block of 8 by 4 pixels (never seen in the street).
        gl.colorMask(false, false, false, false); if (G.hall.day) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(0.08, 3); } use('depth', 'world'); tris('world'); gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, false); gl.depthMask(false); use(G.hall.look || 'world', 'world'); tris('world'); if (G.hall.sky) { use(G.hall.sky, 'whole'); tris('whole'); } gl.depthMask(true);
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); use('board', 'board'); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.min(boards.length, RGL_BOARDS)); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        if (G.hall.solid) G.hall.solid(G, use);
        if (view.bodies) view.bodies(cw, ch, port, twice);
        if (cam.things && cam.things.length) rglThings(G, cam.things, use);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        use(G.hall.decals || 'mark', 'mark'); tris('mark');
        if (!port && !G.hall.day && !G.low) { use('cone', 'cone'); gl.drawArraysInstanced(gl.TRIANGLES, 0, G.mesh.cone.n, G.hall.lamps.length); }
        if (G.hall.glow) G.hall.glow(G, use, cam);
        gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -2); use('puff', 'puff'); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.min(puffs.length, RGL_PUFFS)); gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.disable(gl.BLEND); gl.depthMask(true);
        };
        // The rifle's scope before your eye: behind its housing nothing of the place need be drawn.
        const rim = gun && cam.gun && cam.lens && rglRim(cam, cw, ch, k); if (rim && rim.hide) { const [x, y, w, h] = rim.hide; gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, h); gl.depthMask(true); gl.clearDepth(0); gl.clear(gl.DEPTH_BUFFER_BIT); gl.clearDepth(1); gl.disable(gl.SCISSOR_TEST); }
        scene(cam, cam.port && cam.port.map(v => Math.round(v * k)));
        // What is in your hands: the gun, its glass over it; the knife hand is the same program again, at its own place.
        const arms = (m, P, g) => { const M = G.mesh[m]; rglReach(P, M, g); const u = G.prog.gun.u, t = new Date(), draw = (a, b) => gl.drawElements(gl.TRIANGLES, b - a, gl.UNSIGNED_INT, a * 4); use('gun', m); gl.uniform4fv(u.Pt, rglSeen(P, g)); gl.uniform2fv(u.shape, P.shape || [0, 0]); gl.uniform1i(u.afar, 0); gl.uniform1i(u.lite, rglLite(G)); gl.uniform1i(u.clock, t.getHours() * 100 + t.getMinutes()); gl.enable(gl.CULL_FACE); draw(0, P[48] || P[49] || P[50] ? M.clear : M.load); gl.disable(gl.CULL_FACE); if (M.n > M.clear) { gl.enable(gl.BLEND); gl.depthMask(false); draw(M.clear, M.n); gl.depthMask(true); gl.disable(gl.BLEND); } };
        if (gun) { gl.clear(gl.DEPTH_BUFFER_BIT); arms(gun, cam.gun.parts || RGL_STILL, cam.gun); }
        if (cam.blade && G.mesh.knife) arms('knife', RGL_STILL, cam.blade);
        // The rifle's scope: the same place once more, larger, inside the glass.
        if (rim) {
            rglMesh(G, 'eye', rim.fan, [[0, 4]]); cut(rim.port); gl.disable(gl.BLEND); gl.depthMask(true); gl.clearDepth(0); gl.clear(gl.DEPTH_BUFFER_BIT); gl.clearDepth(1); gl.colorMask(false, false, false, false); gl.depthFunc(gl.ALWAYS); use('eye', 'eye'); tris('eye'); gl.depthFunc(gl.LEQUAL); gl.colorMask(true, true, true, false);
            rglBlock(G, Object.assign({}, cam, { focal: cam.lens.focal }), G.hall, cw, ch, k); scene(cam, rim.port, true); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); use('eye', 'eye'); tris('eye'); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
        }
        gl.disable(gl.SCISSOR_TEST); gl.bindVertexArray(null); G.shown = true;
        if (timed) gl.endQuery(G.timer.TIME_ELAPSED_EXT);
        return true;
    }
    // The rim of the glass cam.lens on the screen, as the gun has it just now: { fan: corners for 'eye', port: the square round it, px from the top left; hide: what its housing surely covers, px from the bottom left: [x, y, w, h] }. null: not before you.
    function rglRim(cam, cw, ch, k) {
        const g = cam.gun, L = cam.lens, m = rglTurn(...g.r), f = 2 * g.focal * k, at = (x, z) => { const p = rgAdd(rglMul(m, [x, L.y, L.z + z]), g.o); return p[1] > 0.02 ? [p[0] * f / cw / p[1], p[2] * f / ch / p[1]] : null; }, N = 44, mid = at(0, 0), rim = Array.from({ length: N }, (_, i) => { const a = i / N * 6.2832; return [at(L.r * Math.cos(a), L.r * Math.sin(a)), Math.cos(a), Math.sin(a)]; }); if (!mid || rim.some(q => !q[0])) return null;
        const box = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => at(x * L.hide, z * L.hide)), px = box.map(q => q && [(q[0] + 1) / 2 * cw, (q[1] + 1) / 2 * ch]), low = i => Math.ceil(Math.max(...(i ? [0, 1] : [0, 3]).map(j => px[j][i]))) + 2, high = i => Math.floor(Math.min(...(i ? [2, 3] : [1, 2]).map(j => px[j][i]))) - 2, hide = box.every(Boolean) ? [Math.max(0, low(0)), Math.max(0, low(1)), high(0) - Math.max(0, low(0)), high(1) - Math.max(0, low(1))] : null;
        const xs = rim.map(q => (q[0][0] + 1) / 2 * cw), ys = rim.map(q => (1 - q[0][1]) / 2 * ch), x = Math.floor(Math.min(...xs)) - 1, y = Math.floor(Math.min(...ys)) - 1; return { hide: hide && hide[2] > 0 && hide[3] > 0 ? hide : null, fan: rim.flatMap((q, i) => { const n = rim[(i + 1) % N]; return [...mid, 0, 0, ...q[0], q[1], q[2], ...n[0], n[1], n[2]]; }), port: [x, y, Math.ceil(Math.max(Math.max(...xs) - x, Math.max(...ys) - y)) + 1] };
    }
    // An office PC: the bodies are drawn with less, or the picture had to lose sharpness (then it stays so).
    const rglLite = G => G.low || (G.body ? G.body.ease >= 1 : (G.lite = G.lite || G.q < 1)) ? 1 : 0;
    // Things out in the world with a gun's surface (a grenade in the air): { mesh, p: where, m: its turn (9 numbers, by rows), s: how large }. At most RGL_THINGS.
    function rglThings(G, list, use) {
        const gl = G.gl, D = G.data, eye = [D[16], D[17], D[18]], look = [20, 28, 24].map(i => [D[i], D[i + 1], D[i + 2]]), u = G.prog.gun.u, P = RGL_THING.fill(0); rglArms(G, list.slice(0, RGL_THINGS).map(t => t.mesh));
        gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.depthMask(true);
        list.slice(0, RGL_THINGS).forEach(t => {
            const M = G.mesh[t.mesh]; if (!M) return; const o = rgAdd(t.p, eye, -1);
            // As your eyes have it: right, ahead, up.
            look.forEach((a, k) => { const r = [0, 1, 2].map(j => (a[0] * t.m[j] + a[1] * t.m[3 + j] + a[2] * t.m[6 + j]) * (t.s || 1)); for (let i = 0; i < 8; i++) P.set([...r, rgDot3(a, o)], i * 12 + k * 4); });
            use('gun', t.mesh); gl.uniform4fv(u.Pt, P); gl.uniform2f(u.shape, 0, 0); gl.uniform1i(u.afar, 1); gl.uniform1i(u.lite, rglLite(G)); gl.drawElements(gl.TRIANGLES, M.body, gl.UNSIGNED_INT, 0);
        }); gl.disable(gl.CULL_FACE);
    }
    function rglStep(G, view) { try { G.todo.shift()(view.makeCanvas); } catch (e) { G.bad = true; console.warn('Range:', e); } }

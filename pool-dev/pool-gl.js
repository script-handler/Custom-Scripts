    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — GPU RENDERER (WebGL2)
    // ═══════════════════════════════════════════════════════════════════
    // Table, balls, cue and room as lit meshes on their own canvas under the 2D one, which keeps the guides, rings and
    // marks (pgRender). Without WebGL2, pgRender paints the scene itself.
    //   light       three lamps over the table: area-light shadows in closed form, reflected in balls, wood and cue
    //   room        a box round the table (pool-pub.js paints its walls and floor), seen directly and in every reflection
    //   order       cloth, shadows (multiplied on), table, balls, cue, what stands in the room, then the room where nothing was drawn
    //   resolution  steps down while frames come late, and back (pool-gpu.js: pglPace)
    const PGL_BALLS = 24;
    const PGL_HEAD = `#version 300 es
precision highp float;precision highp int;
layout(std140) uniform Fr{mat4 M;vec4 eye,rt,up,fw,tab,rail,pc,ps,pr,f0,f1,wood,cap,mk;vec4 sp[6];vec4 B[24];vec4 C[24];};
const float LH=300.,LS=310.;
`;
    // eye.w ortho · rt.w, up.w canvas px · fw.w focal/px · tab HL HW IX IY · rail OX OY top R · pc, ps corner and middle pocket
    // (drop, back) · pr radii, nose, balls · f0 f1 cloth centre and edge · f0.w vignette · f1.w sign on · mk baulk, D, snooker, spots
    const PGL_FRAG = PGL_HEAD + `
uniform sampler2D tWall,tFloor,tSign,tAO,tNoise,tGrain;out vec4 o;
vec3 toEye(vec3 p){return eye.w>.5?vec3(0,0,1):normalize(eye.xyz-p);}
float lit(vec3 p,vec3 n,float w){float e=0.;for(int i=-1;i<2;i++){vec3 l=vec3(float(i)*LS,0,LH)-p;float d=dot(l,l),k=inversesqrt(d);e+=max((dot(n,l)*k+w)/(1.+w),0.)*max(l.z,0.)*k*LH*LH/d;}return e*.7;}
float lamps(vec3 p,vec3 r,float soft){if(r.z<.03)return 0.;float t=(LH-p.z)/r.z;vec2 q=p.xy+r.xy*t;q.x-=LS*clamp(floor(q.x/LS+.5),-1.,1.);vec2 d=abs(q)-vec2(78,16);float s=length(max(d,0.))+min(max(d.x,d.y),0.)-22.;return smoothstep(soft,-soft,s);}
// A row of wide lamps lights the table evenly: half as bright in a corner as in the middle.
float even(float e){return 1.6*e/(e+.6);}
vec3 cloth(float e){e=even(e);return mix(f1.rgb,f0.rgb,smoothstep(.0,.95,e))*(.38+.68*e);}
float seg(vec2 p,vec2 a,vec2 b,float r){vec2 h=b-a,g=p-a;return length(g-h*clamp(dot(g,h)/max(dot(h,h),1e-4),0.,1.))-r;}
float hole(vec2 p){p=abs(p);return min(seg(p,pc.xy,pc.zw,pr.x),seg(p,ps.xy,ps.zw,pr.y));}
// The walls side by side in tWall, each left to right as seen from the table: +x, -y, -x, +y.
vec3 wall(vec3 q,vec3 sg,bool X,float lod){float s=X?-q.y/1350.*sg.x:q.x/1500.*sg.y,k=X?(sg.x>0.?0.:2.):(sg.y>0.?3.:1.);return textureLod(tWall,vec2((k+.5+.5*s)*.25,1.-(q.z+300.)/792.),lod).rgb;}
// What a ray from p meets in the room; lod: how far out of focus.
vec3 room(vec3 p,vec3 d,float lod){
 vec3 c=p-vec3(0,0,250),sg=vec3(d.x<0.?-1.:1.,d.y<0.?-1.:1.,d.z<0.?-1.:1.),t=(vec3(1500,1350,550)-c*sg)/max(abs(d),1e-5);
 float m=max(min(t.x,min(t.y,t.z)),0.);vec3 q=p+d*m;if(eye.w<.5)lod=max(lod,log2(m*.4/fw.w)+.3);
 if(t.z<=min(t.x,t.y)){
  if(d.z>0.)return vec3(.060,.042,.032);
  vec2 g=(vec2(1500,1350)-q.xy*sg.xy)/max(abs(d.xy),1e-5);bool Y=g.x<g.y;
  return textureLod(tFloor,q.xy/vec2(3000,2700)+.5,lod).rgb+wall(q+vec3(d.xy,-d.z)*min(g.x,g.y),sg,Y,5.5)*(.05+.5*pow(1.+d.z,4.));}
 bool X=t.x<t.y;vec3 w=wall(q,sg,X,lod);
 if(X&&f1.w>.5){vec2 h=vec2(288,162),g=vec2(-sg.x*q.y,q.z-102.),e=abs(g)-h;float ds=length(max(e,0.))+min(max(e.x,e.y),0.);
  w+=vec3(.55,.16,.30)*exp(-max(ds,0.)/90.)*.35;
  vec3 im=textureLod(tSign,vec2(.5,.5)+vec2(g.x,-g.y)/(2.*h),max(lod+1.2,0.)).rgb;float b=1.3*exp2(lod);
  w=mix(w,vec3(.008,.005,.008),smoothstep(b,-b,ds-14.));w=mix(w,vec3(1.,.36,.66)*1.5,smoothstep(2.+b,0.,abs(ds-14.)));w=mix(w,im*.95,smoothstep(b,-b,ds));}
 return w;}
vec3 fin(vec3 c){vec2 v=gl_FragCoord.xy/vec2(rt.w,up.w)-vec2(.5,.45);c*=1.-f0.w*smoothstep(.08,.62,dot(v,v)*1.5);
 vec3 x=max(c-.7,0.);c=min(c,.7)+.3*(1.-exp(-x/.3));
 return pow(c,vec3(.4545))+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;}
// Balls as occluders of a point: x what is left of the sky, y of the nearest lamp.
vec2 balls(vec3 p,vec3 n,int me){vec2 a=vec2(1);float R=rail.w,x=clamp(p.x,-LS,LS);vec3 L=normalize(vec3(x,0,LH)-p);
 for(int i=0;i<int(pr.w);i++){if(i==me)continue;vec3 q=B[i].xyz-p;float d=dot(q,q);if(d>150.*R*R)continue;
  a.x*=1.-clamp(dot(n,q)*inversesqrt(d),0.,1.)*min(R*R/d,1.);float b=dot(q,L);
  if(b>0.)a.y*=smoothstep(-.25,.25,(sqrt(max(d-b*b,0.))-R)/(b+R));}
 return a;}
`;
    const PGL_VERT = PGL_HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in float m;out vec3 P,N;flat out float K;void main(){P=p;N=n;K=m;gl_Position=M*vec4(p,1);}';
    const PGL_SRC = {
        // The bed: worsted cloth, cushion shade (tAO), chalk lines and spots, holes cut by coverage.
        bed: [PGL_VERT, `in vec3 P;void main(){vec2 p=P.xy;float h=hole(p),a=clamp(h/max(fwidth(h),1e-4)+.5,0.,1.);if(a<=0.)discard;
 vec3 V=toEye(P);float ao=texture(tAO,p/(2.*tab.zw)+.5).r,e=lit(P,vec3(0,0,1),0.);
 float n=texture(tNoise,p/54.).r+texture(tNoise,p.yx/23.).r-1.,w=texture(tNoise,p/760.).r-.5;
 vec3 c=cloth(e*mix(.12,1.,ao))*mix(.62,1.,ao)*(1.+.20*n+.16*w);
 c+=f0.rgb*pow(1.-V.z,4.)*.16*e;
 float px=max(length(fwidth(p)),.05),k=0.;
 if(mk.z>.5){k=smoothstep(.7+px,.7-px*.2,abs(p.x-mk.x));vec2 d=p-vec2(mk.x,0);if(d.x<0.)k=max(k,smoothstep(.7+px,.7-px*.2,abs(length(d)-mk.y)));}
 for(int i=0;i<int(mk.w);i++)k=max(k,smoothstep(sp[i].z+px*.7,sp[i].z-px*.7,length(p-sp[i].xy)));
 c=mix(c,vec3(.80,.76,.66)*(.25+.6*even(e)),k*.42);c*=.35+.65*smoothstep(-.5,4.5,h);o=vec4(fin(c),a);}`],
        // One quad per ball, multiplied onto the cloth: contact shade and a soft shadow from each lamp.
        shade: [PGL_HEAD + 'layout(location=0) in vec3 p;out vec2 Q;flat out int I;void main(){I=gl_InstanceID;vec3 c=B[I].xyz;Q=c.xy+p.xy*rail.w*7.;gl_Position=c.z<rail.w*.8?vec4(2,2,2,1):M*vec4(Q,0,1);}',
            `in vec2 Q;flat in int I;void main(){float R=rail.w;vec3 q=B[I].xyz-vec3(Q,0);float d=dot(q,q),ao=1.-q.z*inversesqrt(d)*min(R*R/d,1.),v=0.,W=0.;
 for(int i=-1;i<2;i++){vec3 l=vec3(float(i)*LS,0,LH)-vec3(Q,0);float dl=dot(l,l),k=inversesqrt(dl);l*=k;float w=l.z*l.z/dl,b=max(dot(q,l),1e-3),a=sqrt(max(d-b*b,0.))/b,r=R/b,s=.17;
  v+=w*(1.-min(1.,r*r/(s*s))*(1.-smoothstep(abs(r-s),r+s,a)));W+=w;}
 vec2 g=abs(Q-B[I].xy)/(7.*R);float f=mix(.80*v/W+.20*ao,1.,smoothstep(.7,1.,max(g.x,g.y)));f*=mix(.55,1.,smoothstep(0.,1.,ao*1.3));o=vec4(vec3(pow(max(f,.02),.4545)),1);}`],
        // The cue's shadow: its axis thrown onto the cloth from each lamp, softer the higher it runs.
        cueShade: [PGL_HEAD + 'layout(location=0) in vec3 p;uniform vec4 a,b;out vec2 Q;void main(){vec2 d=normalize(b.xy-a.xy),n=vec2(-d.y,d.x);Q=mix(a.xy-d*30.,b.xy+d*60.,p.x*.5+.5)+n*p.y*(p.x<0.?50.:150.);gl_Position=M*vec4(Q,0,1);}',
            `in vec2 Q;uniform vec4 a,b;void main(){float v=0.,W=0.;
 for(int i=-1;i<2;i++){vec3 l=vec3(float(i)*LS,0,LH);vec2 s=a.xy+(a.xy-l.xy)*a.z/(LH-a.z),e=b.xy+(b.xy-l.xy)*b.z/(LH-b.z),h=e-s;
  float t=clamp(dot(Q-s,h)/dot(h,h),0.,1.),r=mix(a.w,b.w,t),z=mix(a.z,b.z,t)*.17,d=length(Q-s-h*t);vec3 u=l-vec3(Q,0);float w=1./dot(u,u);w*=w;
  v+=w*min(1.,r/z)*(1.-smoothstep(max(r-z,0.),r+z,d));W+=w;}
 o=vec4(vec3(pow(1.-.72*v/W,.4545)),1);}`],
        // Cushions, wood, pocket collars and pocket walls: one mesh, by material K.
        table: [PGL_VERT, `in vec3 P,N;flat in float K;void main(){vec3 n=normalize(N),V=toEye(P);float a=1.;if(dot(n,V)<0.&&K<2.5)n=normalize(n-V*dot(n,V)*1.02);vec3 R=reflect(-V,n),c;
 vec2 q=abs(P.xy)-tab.zw;bool S=q.x>q.y;vec2 u=(S?P.yx:P.xy)*vec2(1./420.,1./52.);if(abs(n.z)<.5)u.y=P.z/52.;u+=S?vec2(.31,.17):vec2(P.y>0.?.6:0.);
 vec4 g=texture(tGrain,u);float h=hole(P.xy),e=lit(P,n,.15),ev=even(e),nz=texture(tNoise,vec2(P.x+P.y,P.z*1.4+P.x-P.y)/54.).r-.5;
 if(K<.5){vec2 b=balls(P,n,-1);c=cloth(e*1.12*b.y)*mix(.42,1.,smoothstep(-2.,pr.z,P.z))*mix(.6,1.,b.x)*(1.+.4*nz);c+=f0.rgb*pow(1.-max(dot(n,V),0.),4.)*.12;}
 else if(K<1.5){a=clamp(h/max(fwidth(h),1e-4)+.5,0.,1.);if(a<=0.)discard;
  c=mix(wood.rgb,g.rgb*g.rgb,g.a*(g.r>.5?.45:.9));c*=(.16+1.15*ev)*(1.+.25*nz);
  float F=.04+.5*pow(1.-max(dot(n,V),0.),5.);c+=F*room(P,R,6.5)*1.6+F*lamps(P,R,46.)*vec3(4.2,3.5,2.7);
  if(mk.z<.5&&n.z>.8){vec2 s=abs(P.xy),m=tab.zw+.5*(rail.xy-tab.zw),d=S?vec2(s.x-m.x,s.y<62.5?s.y:s.y-125.):vec2(s.x-125.*clamp(floor(s.x/125.+.5),1.,3.),s.y-m.y);
   float r=length(d),f=fwidth(r)+.05;vec3 pl=mix(vec3(.80,.77,.70),vec3(.62,.80,.82),.5+.5*sin(d.x*.9+d.y*1.3+V.x*6.))*(.45+.95*ev)+lamps(P,R,60.)*.35;
   c=mix(c,vec3(.45,.27,.08)*(.3+e),smoothstep(4.7+f,4.7-f,r));c=mix(c,pl,smoothstep(3.7+f,3.7-f,r));}
  c*=mix(.45,1.,smoothstep(.2,3.,max(q.x,q.y)))*mix(.35,1.,smoothstep(3.,16.,h))*(1.-.45*smoothstep(.7,.1,abs(q.x-q.y))*step(0.,min(q.x,q.y)));c*=mix(.25,1.,smoothstep(-48.,4.,P.z));}
 else if(K<2.5){float m=cap.w,F=m>.5?1.:.05+.4*pow(1.-max(dot(n,V),0.),5.);vec3 r=(room(P,R,8.)*1.5+lamps(P,R,m>.5?34.:70.)*vec3(3.4,2.9,2.3))*smoothstep(rail.z-5.,rail.z+.6,P.z);
  c=m>.5?cap.rgb*(r+.10+.35*e):cap.rgb*(.12+e)*(1.+.7*nz)+F*r;c*=mix(.12,1.,smoothstep(rail.z-9.,rail.z+1.,P.z));}
 else{float d=smoothstep(-34.,rail.z,P.z);c=K>3.5?vec3(0):cap.rgb*.13*d*d*(.3+max(dot(n,vec3(-sign(P.xy)*.6,0.)),0.))+(K>3.5?cap.rgb*.10*pow(smoothstep(-22.,2.,h),2.):vec3(0));}
 o=vec4(fin(c),a);}`],
        // Balls: body colours turned by the physics, clear-coat reflections of lamps, cloth, other balls and the room.
        ball: [PGL_HEAD + `layout(location=0) in vec3 p;layout(location=3) in vec3 ax;layout(location=4) in vec3 az;out vec3 P;flat out vec3 X,Z;flat out int I;void main(){I=gl_InstanceID;X=ax;Z=az;vec3 c=B[I].xyz;P=c+p*rail.w;
 if(eye.w>.5){gl_Position=M*vec4(P,1);return;}vec3 t=normalize(eye.xyz-c),r=normalize(rt.xyz-t*dot(rt.xyz,t)),u=cross(t,r);
 vec4 q=M*vec4(c,1);float d=q.w-rail.w*dot(p,t);q.z=(1.000444-4.000889/d)*q.w;q.xy+=vec2(dot(p,r)/rt.w,dot(p,u)/up.w)*2.*rail.w*fw.w;gl_Position=q;}`,
            `in vec3 P;flat in vec3 X,Z;flat in int I;uniform sampler2D tNum;void main(){float R=rail.w;vec3 ctr=B[I].xyz,n=normalize(P-ctr),V=toEye(P),r=reflect(eye.w>.5||fw.z<-.97?vec3(.62,-.78,0):-V,n),c=C[I].rgb;float kind=B[I].w,id=C[I].w;
 vec3 ivory=vec3(.86,.82,.72);float x=dot(n,X),z=dot(n,Z),s=x<0.?-1.:1.;vec2 uv=vec2(dot(n,cross(Z,X))*s,-z)/.92+.5,cell=vec2(mod(id,4.),floor(id*.25));
 float ink=textureLod(tNum,(cell+clamp(uv,.02,.98))*.25,clamp(log2(max(length(dFdx(n)),length(dFdy(n)))*278.),0.,5.)).r;
 if(kind>1.5){float f=fwidth(z);c=mix(c,ivory,smoothstep(.46-f,.46+f,abs(z)));}
 if(kind>.5){float f=fwidth(x);c=mix(c,mix(vec3(.012),ivory,ink),smoothstep(.888-f,.888+f,abs(x)));}
 vec2 oc=balls(P,n,I);float best=1e9;int hit=-1;
 for(int i=0;i<int(pr.w);i++){if(i==I)continue;vec3 q=B[i].xyz-P;float b=dot(q,r);if(b<=0.)continue;float h=b*b-dot(q,q)+R*R;if(h>0.){float t=b-sqrt(h);if(t<best){best=t;hit=i;}}}
 vec3 rc;float la=0.,bl=clamp(log2(1400./(R*(eye.w>.5?length(vec2(M[0][0],M[1][0]))*rt.w*.5:fw.w/distance(eye.xyz,ctr)))),2.,7.);
 if(hit>=0){vec3 q=P+r*best,m=(q-B[hit].xyz)/R;rc=C[hit].rgb*(.12+lit(q,m,.3))*(.4+.6*smoothstep(-1.,.2,m.z));}
 else if(r.z<0.){vec3 q=P-r*P.z/r.z;vec2 w=abs(q.xy);
  if(w.x<tab.x&&w.y<tab.y)rc=cloth(lit(q,vec3(0,0,1),0.))*smoothstep(.1,1.7,length(q.xy-ctr.xy)/R)*step(0.,hole(q.xy));
  else if(w.x<tab.z&&w.y<tab.w)rc=f1.rgb*.8;else if(w.x<rail.x&&w.y<rail.y)rc=wood.rgb*.5;else rc=room(P,r,bl);}
 else{rc=room(P,r,bl)*1.5;la=lamps(P,r,5.)*oc.y;}
 float nv=max(dot(n,V),0.),F=.045+.75*pow(1.-nv,5.),up=n.z*.5+.5,low=smoothstep(-1.05,.35,n.z);
 vec3 bounce=cloth(lit(vec3(ctr.xy,0),vec3(0,0,1),0.));
 vec3 amb=mix(bounce*.75,vec3(.17,.145,.125),up)*oc.x*mix(.25,1.,low);
 c=c*(lit(P,n,.32)*1.02*mix(.35,1.,oc.y)*mix(.55,1.,low)+amb)+c*c*.05;
 c+=F*rc*mix(.6,1.,oc.x)+la*vec3(1.25,1.16,1.02)*(.75+F)+lamps(P,r,70.)*.055*oc.y;c*=smoothstep(-4.,.6,ctr.z/R);o=vec4(fin(c),1);}`],
        // The cue: a tapered rod wearing its unrolled map (pglCueMap): tC colours, tK metal, glow, rough.
        cue: [PGL_HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec3 n;uniform vec4 a,b;uniform vec3 e1,e2;out vec3 P,N;out vec2 U;void main(){vec3 x=normalize(b.xyz-a.xyz),s=e1*cos(p.z)+e2*sin(p.z);P=mix(a.xyz,b.xyz,p.x)+s*p.y;N=s*n.y+x*n.x;U=vec2(p.x,p.z/6.2831853+.5);gl_Position=M*vec4(P,1);}',
            `in vec3 P,N;in vec2 U;uniform sampler2D tC,tK;uniform vec4 band;uniform vec3 s0,s1,s2;void main(){vec3 n=normalize(N),V=toEye(P),r=reflect(-V,n),c=texture(tC,U).rgb,k=texture(tK,U).rgb;
 float rough=smoothstep(.75,1.,k.b),gl=1.-smoothstep(.2,.35,abs(k.b-.5)),nv=max(dot(n,V),0.),F=(.045+.7*pow(1.-nv,5.))*(1.-.85*rough),e=lit(P,n,.3);
 float hz=k.r>.5?smoothstep(-.10,.14,r.z):smoothstep(-.5,.7,r.z);vec3 rm=mix(cloth(.6)*.8,k.r>.5?room(P,vec3(r.xy,max(r.z,.02)),6.)*1.6:vec3(.24,.17,.17),hz),la=(k.r>.5?lamps(P,r,14.):.42*pow(max(dot(n,normalize(V+vec3(0,0,1))),0.),mix(90.,14.,rough)))*vec3(1.5,1.36,1.15);
 vec3 dif=c*(e*.92+mix(cloth(.5)*.5,vec3(.17,.15,.13),n.z*.5+.5))+F*rm+la*(1.-.9*rough)*.75;
 vec3 met=c*(rm*1.9+.12+.5*e*e)+c*la*2.2+F*.3;c=mix(mix(dif,met,k.r),c*1.35+.25*pow(nv,6.),k.g);
 if(band.y>band.x){float t=(U.x-band.x)/(band.y-band.x);if(t>0.&&t<1.)c+=mix(mix(s1,s2,step(.5,t)),s0,smoothstep(.45,.0,abs(t-.5)))*pow(sin(t*3.14159),2.)*band.z*gl;}
 o=vec4(fin(c),1);}`],
        // The room, where nothing was drawn; and 2D's table shadow, the only thing drawn into alpha there.
        room: [PGL_HEAD + 'layout(location=0) in vec3 p;out vec3 D;void main(){D=fw.xyz+rt.xyz*p.x*.5*rt.w/fw.w+up.xyz*p.y*.5*up.w/fw.w;gl_Position=vec4(p.xy,1,1);}',
            'in vec3 D;void main(){o=vec4(fin(room(eye.xyz,normalize(D),.7)),1);}'],
        // What stands in it, lit when it was built; its lamps and string lights, a bright spot in a halo (m: the bulb's radius).
        prop: [PGL_HEAD + 'layout(location=0) in vec3 p;layout(location=2) in float m;out vec3 L;void main(){L=pow(vec3(floor(m/65536.),mod(floor(m/256.),256.),mod(m,256.))/255.,vec3(2.2));gl_Position=M*vec4(p,1);}',
            'in vec3 L;void main(){o=vec4(fin(L),1);}'],
        bulb: [PGL_HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in float m;out vec3 L;void main(){L=n;gl_Position=M*vec4(p,1);gl_PointSize=min(m*10.*fw.w/max(gl_Position.w,1.),up.w*.4);}',
            'in vec3 L;void main(){float d=length(gl_PointCoord-.5)*2.,f=max(fwidth(d),.04);vec2 v=gl_FragCoord.xy/vec2(rt.w,up.w)-vec2(.5,.45);o=vec4((mix(L,vec3(1),.5)*smoothstep(.2+f,.2-f,d)+L*.5*pow(max(1.-d,0.),2.5))*(1.-f0.w*smoothstep(.08,.62,dot(v,v)*1.5)),1);}'],
        back: [PGL_HEAD + 'layout(location=0) in vec3 p;out vec2 Q;void main(){Q=p.xy*(rail.xy+60.);gl_Position=M*vec4(Q,-60,1);}',
            'in vec2 Q;void main(){vec2 d=abs(Q)-rail.xy+22.,e=abs(Q+vec2(0,9))-rail.xy+22.;float s=length(max(d,0.))+min(max(d.x,d.y),0.)-21.,t=length(max(e,0.))-22.;o=vec4(0,0,0,s<0.?1.:.5*smoothstep(34.,0.,t));}'],
    };

    // ── Meshes ────────────────────────────────────────────────────────
    // Ear clipping: a simple polygon's triangles, as point indices.
    function pglEars(pts) {
        const X = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        let ix = pts.map((_, i) => i), out = [], area = 0;
        pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; });
        if (area < 0) ix.reverse();
        while (ix.length > 3) {
            const n = ix.length;
            let k = ix.findIndex((_, i) => {
                const t = [ix[(i + n - 1) % n], ix[i], ix[(i + 1) % n]], [a, b, c] = t.map(j => pts[j]);
                return X(a, b, c) > 1e-6 && !ix.some(j => t.indexOf(j) < 0 && X(a, b, pts[j]) >= 0 && X(b, c, pts[j]) >= 0 && X(c, a, pts[j]) >= 0);
            });
            if (k < 0) k = 0;
            out.push(ix[(k + n - 1) % n], ix[k], ix[(k + 1) % n]);
            ix.splice(k, 1);
        }
        return out.concat(ix);
    }
    function pglTableMesh(cfg, table) {
        const out = [], T = pgRailZ(cfg), N = pgNoseZ(cfg), CU = cfg.cushionWidth, RL = cfg.railWidth - CU, IX = cfg.halfLength + CU, IY = cfg.halfWidth + CU;
        // Cushions: a rounded nose over an undercut face, swept along the collider's outline; the top sloping up to the rail.
        pgCushions(cfg, table).forEach(c => {
            const v = PG_INWARD[pgCushionSide(cfg, c)], pts = c.top.filter((p, i) => !i || Math.hypot(p[0] - c.top[i - 1][0], p[1] - c.top[i - 1][1]) > 0.02), n = pts.length;
            const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), sg = area > 0 ? 1 : -1;
            const nrm = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; return pgUnit((b[1] - a[1]) * sg, (a[0] - b[0]) * sg); });
            const topAt = (x, y) => N + (T - N) * Math.max(0, Math.min(1, -((x - c.nose[0][0]) * v[0] + (y - c.nose[0][1]) * v[1]) / CU)), k = (T - N) / CU, U = pcNorm([v[0] * k, v[1] * k, 1]);
            const row = (off, dz, f) => pts.map((p, i) => { const m = nrm[i], x = p[0] - m[0] * off, y = p[1] - m[1] * off; return [[x, y, topAt(x, y) + dz], f(m)]; });
            const lip = row(2.4, 0, () => U);
            pglGrid(out, [lip, row(0.8, -0.25, m => pcNorm([U[0] + m[0] * 0.7, U[1] + m[1] * 0.7, U[2]])), row(0, -1.5, m => pcNorm([m[0], m[1], 0.2])), row(0, -3, m => pcNorm([m[0], m[1], -0.2])),
                pts.map((p, i) => { const u = 3.2 * Math.max(0, 1 - (topAt(p[0], p[1]) - N) / (T - N) * 1.5); return [[p[0] - nrm[i][0] * u, p[1] - nrm[i][1] * u, -8], pcNorm([nrm[i][0], nrm[i][1], -0.35])]; })], 0);
            const poly = [[pts[0], U]].concat(lip, [[pts[n - 1], U]]);
            pglEars(poly.map(q => q[0])).forEach(i => out.push(poly[i][0][0], poly[i][0][1], topAt(poly[i][0][0], poly[i][0][1]), U[0], U[1], U[2], 0));
        });
        // The rail: one profile (k out from the cloth, z, normal) round a frame, mitred inside and rounded outside.
        const rc = 24, prof = [[0, -10, -1, 0], [0, T + 0.1, -0.8, 0.6], [0.8, T + 0.35, -0.1, 1], [RL - 9, T + 0.35, 0, 1]];
        for (let i = 1; i <= 6; i++) { const t = i * Math.PI / 12; prof.push([RL - 9 + 9 * Math.sin(t), T - 8.65 + 9 * Math.cos(t), Math.sin(t), Math.cos(t)]); }
        prof.push([RL, -14, 1, 0], [RL - 3, -40, 0.97, -0.24], [RL - 12, -52, 0.7, -0.7]);
        pglGrid(out, prof.map(([k, z, nk, nz]) => {
            const row = [];
            [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sy], q) => {
                for (let i = 0; i <= 8; i++) {
                    const t = (q + i / 8) * Math.PI / 2, d = [Math.cos(t), Math.sin(t)], r = k - (RL - rc);
                    row.push([r > 0 ? [sx * (IX + RL - rc) + d[0] * r, sy * (IY + RL - rc) + d[1] * r, z] : [sx * (IX + k), sy * (IY + k), z], [d[0] * nk, d[1] * nk, nz]]);
                }
            });
            return row.concat([row[0]]);
        }), 1);
        // Pockets: walls and floor, and over the rail a rolled collar.
        table.pockets.forEach(p => {
            // The body's outline g out, its straight sides cut as finely as its curves (one count for every g).
            const raw = g => { const b = pgPocketBody(cfg, p, g, 64); return b.concat([b[0]]); }, cuts = raw(0).map((q, i, a) => (i ? Math.max(1, Math.ceil(Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) / 1.5)) : 0));
            const ring = g => raw(g).reduce((o, q, i, a) => { for (let j = i ? 1 : 0; j <= cuts[i]; j++) { const t = i ? j / cuts[i] : 1, f = i ? a[i - 1] : q; o.push([f[0] + (q[0] - f[0]) * t, f[1] + (q[1] - f[1]) * t]); } return o; }, []), b0 = ring(0), b1 = ring(1), w = ring(0.5), k = p.r / 24;
            const past = m => b0.map(([x, y]) => Math.abs(x) > IX - m || Math.abs(y) > IY - m), over = past(0.5), high = past(1), dir = b0.map((q, i) => pgUnit(b1[i][0] - q[0], b1[i][1] - q[1]));
            const wall = z => w.map((q, i) => [[q[0], q[1], z === null ? (high[i] ? T - 0.2 : -0.2) : z], [-dir[i][0], -dir[i][1], 0]]);
            pglGrid(out, [wall(null), wall(-20), wall(PG_POCKET_FLOOR)], 3);
            pglGrid(out, [wall(PG_POCKET_FLOOR), w.map(() => [[p.x, p.y, PG_POCKET_FLOOR], [0, 0, 1]])], 4);
            pglGrid(out, [[8, 0.05, 0.8, 0.5], [7.3, 0.8, 0.5, 0.85], [5.4, 1.25, 0.1, 1], [2.8, 1.3, -0.1, 1], [1, 0.8, -0.6, 0.8], [0.1, -0.5, -0.95, 0.3], [0, -9, -1, 0]].map(([g, z, nr, nz]) =>
                ring(g * k).map((q, i) => (over[i] ? [[q[0], q[1], T + (z > 0 ? z * k : z)], pcNorm([dir[i][0] * nr, dir[i][1] * nr, nz])] : null))), 2);
        });
        return out;
    }
    // The rod along the cue: position (s, radius, angle), normal (along, out). D: a ball's diameter.
    function pglCueMesh(game, D) {
        const G = PQ_GAME[game] || PQ_GAME.pool, L = G[0], rows = [], r = s => pqDia(G, s) / 2 * D;
        for (let i = 0; i <= 4; i++) { const t = i * Math.PI / 8; rows.push([-0.05 / L * Math.cos(t), r(0) * Math.sin(t), -Math.cos(t), Math.sin(t)]); }
        for (let i = 1; i <= 24; i++) { const s = i / 24 * 0.985; rows.push([s, r(s), -(pqDia(G, s + 0.01) - pqDia(G, s - 0.01)) / 0.04 / L, 1]); }
        for (let i = 0; i <= 4; i++) { const t = i * Math.PI / 8; rows.push([1 + 0.12 / L * Math.sin(t) - 0.12 / L, r(1) * Math.cos(t), Math.sin(t), Math.cos(t)]); }
        const out = [];
        pglGrid(out, rows.map(q => Array.from({ length: 33 }, (_, i) => [[q[0], q[1], (i / 32 - 0.5) * 2 * Math.PI], [q[2], q[3], 0]])), 0);
        return out;
    }

    // ── Textures, painted once ────────────────────────────────────────
    // The cue unrolled: x tip to butt, y round the rod (its top in the middle). kinds: material flags instead of colours.
    function pglCueMap(cue, game, mk, W, H, kinds) {
        const G = PQ_GAME[game] || PQ_GAME.pool, mm = G[0] * G[3], kx = W / mm, cv = mk(W, H), c = cv.getContext('2d'), ky = s => H / (Math.PI * pqDia(G, s) * G[3]);
        const glint = p => !!cue.sheen && cue.sheen.on.split(' ').indexOf(p) >= 0;
        const paint = (key, s, part) => {
            const m = PQ_MATS[key] || [key], t = m[5] ? m[5].t : '';
            if (kinds) return t === 'mirror' || t === 'brushed' || /^(brass|silver)/.test(key) ? (glint(part) ? '#FF0080' : '#FF0000') : t === 'neon' ? '#00FF00' : /linen|pebble|lizard|stitched/.test(t) || /^(tip|rubber)/.test(key) ? '#0000FF' : glint(part) ? '#000080' : '#000000';
            if (t === 'neon') return m[5].c;
            if (!t || t === 'mirror' || typeof DOMMatrix !== 'function') return m[0];
            const tile = pqTile(key, m, 8, mk), pat = c.createPattern(tile.cv, 'repeat');
            pat.setTransform(new DOMMatrix([kx * tile.sx, 0, 0, ky(s) * tile.sy, 0, 0]));
            return pat;
        };
        const band = (a, b, key, part) => { c.fillStyle = paint(key, (a + b) / 2, part); c.fillRect(a * W, 0, (b - a) * W + 0.5, H); };
        // Shapes repeat a turn either side, so those over the seam meet.
        const shape = (pts, style) => { c.fillStyle = style; [-H, 0, H].forEach(o => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1] + o) : c.moveTo(p[0], p[1] + o))); c.closePath(); c.fill(); }); };
        const inlay = (N, s, th, hw, part) => {
            const x = s * W, y = (th + 0.5) * H, a = N.size / 2 * kx, b = hw * ky(s), n = N.shape === 'diamond' ? 4 : 16;
            shape(N.shape === 'window' ? [[x - a, y - b], [x + a, y - b], [x + a, y + b], [x - a, y + b]] : Array.from({ length: n }, (_, i) => [x + a * Math.cos(i / n * 2 * Math.PI), y + b * Math.sin(i / n * 2 * Math.PI)]), paint(N.mat, s, part));
        };
        const turn = d => { const t = d / 360; return t - Math.round(t); };
        (cue.sections || []).forEach(x => band(x[0] / 100, x[1] / 100, x[2], x[3]));
        (cue.rings || []).forEach(x => band(x[0] / 100 - x[1] / 2 / mm, x[0] / 100 + x[1] / 2 / mm, x[2], 'rings'));
        (cue.points || []).forEach(P => {
            const aS = P.apex / 100, bS = P.base / 100;
            for (let i = 0; i < P.n; i++) {
                const th = turn(P.rot + i * 360 / P.n), y = (th + 0.5) * H;
                let e = P.veneers.reduce((t, v) => t + v[1], 0);
                P.veneers.map(v => { const l = [v[0], e]; e -= v[1]; return l; }).concat([[P.core, 0]]).forEach(([col, w]) => {
                    const hw = (Math.PI * pqDia(G, bS) / 2 * G[3] / P.n * P.w + w) * ky(bS);
                    shape([[(aS - w * 4 / mm) * W, y], [bS * W, y - hw], [bS * W, y + hw]], paint(col, (aS + bS) / 2, 'points'));
                });
                if (P.inlay) inlay(P.inlay, bS - (bS - aS) * P.inlay.at, th, P.inlay.size * (P.inlay.shape === 'window' ? 0.2 : 0.3), 'windows');
            }
        });
        (cue.inlays || []).forEach(N => { for (let i = 0; i < N.n; i++) inlay(N, N.at / 100, turn(N.rot + i * 360 / N.n), N.size * (N.shape === 'diamond' ? 0.35 : N.shape === 'window' ? 0.2 : 0.5), 'inlays'); });
        return cv;
    }
    // Cushion shade on the cloth: the cushions from above, blurred.
    function pglShadeMap(cfg, table, mk) {
        const IX = cfg.halfLength + cfg.cushionWidth, IY = cfg.halfWidth + cfg.cushionWidth, W = 1024, k = W / (2 * IX), H = Math.round(2 * IY * k), cv = mk(W, H), c = cv.getContext('2d');
        c.fillStyle = '#FFF'; c.fillRect(0, 0, W, H);
        [[17, 0.75], [4, 0.6]].forEach(([b, a]) => {
            c.save(); c.filter = 'blur(' + b * k + 'px)'; c.globalAlpha = a; c.fillStyle = c.strokeStyle = '#000'; c.lineWidth = 60 * k;
            c.beginPath(); pgCushions(cfg, table).forEach(q => pgTrace(c, q.top.map(p => [(p[0] + IX) * k, (p[1] + IY) * k]))); c.fill();
            c.strokeRect(-30 * k, -30 * k, W + 60 * k, H + 60 * k); c.restore();
        });
        return cv;
    }
    function pglNumbers(mk, font) {
        const cv = mk(1024, 1024), c = cv.getContext('2d');
        c.fillStyle = '#FFF'; c.fillRect(0, 0, 1024, 1024); c.fillStyle = '#000';
        c.font = '700 150px ' + font; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (let i = 1; i < 16; i++) { const x = i % 4 * 256 + 128, y = (i >> 2) * 256 + 128; c.fillText(String(i), x, y + 6); if (i === 6 || i === 9) c.fillRect(x - 38, y + 68, 76, 11); }
        return cv;
    }

    // ── The renderer ──────────────────────────────────────────────────
    const pglCreate = canvas => pglOpen(canvas, pglInit);
    const PGL_UNITS = ['tWall', 'tSign', 'tAO', 'tNoise', 'tGrain', 'tNum', 'tC', 'tK', 'tFloor'];
    function pglInit(G) {
        const gl = G.gl;
        pglPrograms(G, PGL_SRC, PGL_FRAG, 16 + 14 * 4 + 6 * 4 + PGL_BALLS * 8, PGL_UNITS, ['a', 'b', 'e1', 'e2', 'band', 's0', 's1', 's2']);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texStorage2D(gl.TEXTURE_2D, 13, gl.SRGB8_ALPHA8, 4096, 512);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        G.hung = 0; G.pub = null;
        G.inst = gl.createBuffer(); G.axes = new Float32Array(PGL_BALLS * 6);
        pglMesh(G, 'quad', pglQuad(1, 1));
        pglMesh(G, 'ball', pglSphere(56, 28), true);
    }
    // The pub, a piece a frame while the programs link: four walls, the floor, then its bulbs and what stands in it.
    const PGL_PUB = 6;
    function pglHang(G, mk) {
        const gl = G.gl, n = G.hung++, piece = (G.pub = G.pub || pglPub(mk)).next().value;
        gl.activeTexture(gl.TEXTURE0);
        if (n < 4) { gl.texSubImage2D(gl.TEXTURE_2D, 0, n * 1024, 0, gl.RGBA, gl.UNSIGNED_BYTE, piece); if (n === 3) gl.generateMipmap(gl.TEXTURE_2D); }
        else if (n === 4) pglTex(G, 'tFloor', 1, () => piece, true);
        else { pglMesh(G, 'bulb', piece.reduce((a, [x, y, z, r, ink]) => a.concat([x, y, z], pglRgb(ink).map(v => Math.pow(v, 1 / 2.2)), r), [])); pglMesh(G, 'prop', pglProps()); G.pub = null; }
    }
    // Draws pgRender's scene. true: drawn; false: not yet (still linking); null: cannot, the 2D painter takes over.
    // rod: pgCueRod's, or null. shown: [{ b, p }], each ball and where it is.
    function pglDraw(G, scene, rod, shown) {
        if (!G || G.lost || G.bad) return null;
        const ready = pglReady(G) && G.hung === PGL_PUB;
        if (!G.bad && G.hung < PGL_PUB) try { pglHang(G, scene.makeCanvas); } catch (e) { G.bad = true; console.warn('Pool pub:', e); }
        if (!ready) return G.bad || performance.now() - G.since > 6000 ? null : false;
        const gl = G.gl, view = scene.view, w = scene.world, cfg = w.cfg, table = w.table, game = cfg.game || 'pool', mk = scene.makeCanvas, D = G.data, ortho = view.ortho;
        const [cw, ch, timed] = pglFit(G, view.W, view.H, scene.dpr || 1, scene.late);
        // Textures and meshes, when what they show changes.
        const font = (scene.theme && scene.theme.font) || PG_THEME.font, img = pgSignImage(), cue = scene.cue || PQ_SET[0];
        pglTex(G, 'tNoise', 1, () => pglNoise(mk)); pglTex(G, 'tGrain', 1, () => pgGrainTile(mk));
        // The numbers again once a web font has arrived.
        const fontIn = G.key.tNum === font + true || typeof document === 'undefined' || !document.fonts || document.fonts.check('700 20px ' + font);
        pglTex(G, 'tNum', font + fontIn, () => pglNumbers(mk, font));
        if (img) pglTex(G, 'tSign', 1, () => img, true, true);
        const IX = cfg.halfLength + cfg.cushionWidth, IY = cfg.halfWidth + cfg.cushionWidth;
        if (G.key.mesh !== game) {
            G.key.mesh = game;
            pglMesh(G, 'table', pglTableMesh(cfg, table)); pglMesh(G, 'cue', pglCueMesh(game, 2 * cfg.ballR)); pglMesh(G, 'bed', pglQuad(IX, IY));
        }
        pglTex(G, 'tAO', game, () => pglShadeMap(cfg, table, mk), false, true);
        if (rod) { pglTex(G, 'tC', cue.id + game, () => pglCueMap(cue, game, mk, 4096, 256, false), true); pglTex(G, 'tK', cue.id + game, () => pglCueMap(cue, game, mk, 1024, 64, true)); }

        // The frame block, in PGL_HEAD's order.
        const F = view.pose.F, r = view.right, u = view.upv, f = view.fwd, e = view.eye || [0, 0, 1000], dot = a => pcDot(a, e), n = 2, z = 9000;
        if (ortho) { const s = view.pose.s; D.set([2 * s / view.W, 0, 0, 0, 0, 2 * s / view.H, 0, 0, 0, 0, -0.001, 0, 0, 0, 0, 1]); }
        else {
            const a = 2 * F / view.W, b = 2 * F / view.H, c = (z + n) / (z - n), d = -2 * z * n / (z - n);
            for (let i = 0; i < 3; i++) D.set([r[i] * a, u[i] * b, f[i] * c, f[i]], i * 4);
            D.set([-dot(r) * a, -dot(u) * b, -dot(f) * c + d, -dot(f)], 12);
        }
        const mat = scene.felt && typeof scene.felt === 'object' ? scene.felt : PG_FELTS[scene.felt] || PG_FELTS.green, cap = pglRgb((PG_POCKET_CAP[game] || PG_POCKET_CAP.pool).cap);
        const hole = q => { const L = q.kind === 'corner' ? Math.max(0, (IX - Math.abs(q.x)) * Math.abs(q.u[0]) + (IY - Math.abs(q.y)) * Math.abs(q.u[1])) : Math.max(0, IY - Math.abs(q.y)); return [Math.abs(q.x), Math.abs(q.y), Math.abs(q.x) + Math.abs(q.u[0]) * L, Math.abs(q.y) + Math.abs(q.u[1]) * L]; };
        const pc = table.pockets.find(q => q.kind === 'corner'), ps = table.pockets.find(q => q.kind !== 'corner'), marks = pgMarks(table), spots = (marks.spots || []).slice(0, 6), nb = Math.min(PGL_BALLS, shown.length);
        const put = [e.concat(ortho ? 1 : 0), r.concat(cw), u.concat(ch), f.concat((F || 1) * cw / view.W), [cfg.halfLength, cfg.halfWidth, IX, IY], [cfg.halfLength + cfg.railWidth, cfg.halfWidth + cfg.railWidth, pgRailZ(cfg), cfg.ballR],
            hole(pc), hole(ps), [pc.r, ps.r, pgNoseZ(cfg), nb], pglRgb(mat.felt[0]).concat(ortho ? 0 : 0.42), pglRgb(mat.felt[2]).concat(img ? 1 : 0), pglRgb((PG_WOOD[game] || PG_WOOD.pool).near[2]).concat(1), cap.concat(game === 'snooker' ? 1 : 0),
            [marks.baulkX || 0, marks.dR || 0, marks.baulkX !== undefined ? 1 : 0, spots.length]];
        put.forEach((v, i) => D.set(v, 16 + i * 4));
        spots.forEach((s, i) => D.set([s.x, s.y, s.r, 0], 72 + i * 4));
        for (let i = 0; i < nb; i++) {
            const { b, p } = shown[i], look = pgBallLook(game, b.id), M = pgPrint(b.id), q = b.q || [1, 0, 0, 0];
            D.set([p[0], p[1], p[2], look.stripe ? 2 : look.number ? 1 : 0], 96 + i * 4);
            D.set((look.cue ? [0.88, 0.85, 0.77] : pglRgb(look.colour)).concat(b.id), 96 + (PGL_BALLS + i) * 4);
            G.axes.set(pgQuatApply(q, M[0]), i * 6); G.axes.set(pgQuatApply(q, M[2]), i * 6 + 3);
        }
        gl.bindBuffer(gl.UNIFORM_BUFFER, G.ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, D);
        gl.bindBuffer(gl.ARRAY_BUFFER, G.inst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, G.axes);

        // The passes. Alpha is the clear's (3D) or the table's own outline (2D); nothing else writes it.
        const use = (p, m) => { gl.useProgram(G.prog[p].p); gl.bindVertexArray(G.mesh[m].vao); return G.prog[p].u; }, tris = (m, c) => (c === undefined ? gl.drawArrays(gl.TRIANGLES, 0, G.mesh[m].n) : gl.drawArraysInstanced(gl.TRIANGLES, 0, G.mesh[m].n, c));
        gl.viewport(0, 0, cw, ch);
        gl.colorMask(true, true, true, true); gl.depthMask(true); gl.clearColor(0, 0, 0, ortho ? 0 : 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
        if (ortho) { use('back', 'quad'); tris('quad'); }
        gl.colorMask(true, true, true, false);
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        use('bed', 'bed'); tris('bed');
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
        use('shade', 'quad'); tris('quad', nb);
        const rad = s => pqDia(PQ_GAME[game] || PQ_GAME.pool, s) * cfg.ballR, ends = rod && [rod(0).concat(rad(0)), rod(1).concat(rad(0.98))];
        if (rod) { const c = use('cueShade', 'quad'); gl.uniform4fv(c.a, ends[0]); gl.uniform4fv(c.b, ends[1]); tris('quad'); }
        gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        use('table', 'table'); tris('table');
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        use('ball', 'ball'); tris('ball', nb);
        if (rod) {
            const c = use('cue', 'cue'), ax = pcNorm(pcSub(ends[1], ends[0])), side = pcNorm(pcCross(ax, [0, 0, 1])), SH = cue.sheen, band = pqBand(cue, scene.cueT);
            gl.uniform4fv(c.a, ends[0]); gl.uniform4fv(c.b, ends[1]); gl.uniform3fv(c.e1, pcCross(side, ax)); gl.uniform3fv(c.e2, side);
            gl.uniform4fv(c.band, band ? [band[0], band[1], cue.rarity === 'legendary' ? 1.1 : 0.8, 0] : [0, 0, 0, 0]);
            if (SH) [SH.c[0], SH.c[1], SH.c[2] || SH.c[1]].forEach((h, i) => gl.uniform3fv(c['s' + i], pglRgb(h)));
            tris('cue');
        }
        if (!ortho) {
            use('prop', 'prop'); tris('prop');
            use('room', 'quad'); tris('quad');
            gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); use('bulb', 'bulb'); gl.drawArrays(gl.POINTS, 0, G.mesh.bulb.n);
        }
        gl.bindVertexArray(null);
        if (timed) gl.endQuery(G.timer.TIME_ELAPSED_EXT);
        return true;
    }

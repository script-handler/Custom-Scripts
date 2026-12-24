    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE PICTURE (WebGL2, on pool-gpu.js)
    // ═══════════════════════════════════════════════════════════════════
    //   bake     the hall's light, once: every lamp, its shadow through the height field, the neon, the dark corners
    //   depth    the hall's shape first, so what a wall hides is never shaded
    //   world    the hall under that light; the lamps' shine on floor and steel; the muzzle's flash
    //   board, mark, puff, cone, gun    targets, painted marks, smoke and holes, light in the air, your hands
    // The frame block: eye.w time · rt.w, up.w canvas px · fw.w focal px · flash xyz, strength · hall x0 y0 w h · floorUV world to light map
    // · gunO, gunR the gun's place (camera space) and turn, gunO.w how far its slide is back, gunR.w its focal px · misc lamps, frame's light, the gun's light, dim · La lamps, the first's w how thick the air is · Mt materials
    const RGL_HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2DArray;
layout(std140) uniform Fr{mat4 M;vec4 eye,rt,up,fw,flash,hall,floorUV,gunO,gunR,misc;vec4 La[24];vec4 Mt[16];};
`;
    const RGL_FRAG = RGL_HEAD + `
uniform sampler2D tLight,tGrid,tSign;uniform sampler2DArray tMat,tBoard;out vec4 o;
vec3 fin(vec3 c){vec2 v=gl_FragCoord.xy/vec2(rt.w,up.w)-.5;c*=misc.y*(1.-.5*smoothstep(.12,.55,dot(v,v)));vec3 x=max(c-.62,0.);c=min(c,.62)+.38*(1.-exp(-x/.38));
 return pow(c,vec3(.4545))+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;}
vec3 lightAt(vec2 p){vec3 l=textureLod(tLight,floorUV.xy+(p-hall.xy)*floorUV.zw,0.).rgb;return l*l*4.;}
vec3 haze(vec3 c,float d){return mix(c,vec3(.020,.016,.026),1.-exp(-d*La[0].w));}
`;
    const RGL_WORLD = RGL_HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in float m;layout(location=3) in vec2 l;layout(location=4) in vec2 t;invariant gl_Position;out vec3 P,N;out vec2 U,T;flat out float K;';
    const RGL_SRC = {
        bake: [RGL_WORLD + 'void main(){P=p;N=n;K=m;U=l;T=t;gl_Position=vec4(l*2.-1.,0,1);}', `in vec3 P,N;flat in float K;
float top(vec2 p){ivec2 z=textureSize(tGrid,0);return texelFetch(tGrid,clamp(ivec2((p-hall.xy)/hall.zw*vec2(z)),ivec2(0),z-1),0).r*4.;}
float clear(vec3 a,vec3 b){vec3 d=b-a;float n=clamp(ceil(length(d.xy)*8.),3.,70.);for(float i=0.;i<70.;i++){if(i>=n)break;vec3 q=a+d*((i+.6)/n);if(q.z>2.95)break;if(q.z<top(q.xy)-.03)return 0.;}return 1.;}
void main(){vec3 n=normalize(N),a=P+n*(n.z>.5?.02:.17),c=vec3(0);
 for(int i=0;i<int(misc.x);i++){vec3 l=La[i].xyz-P;float d2=dot(l,l);if(d2>130.)continue;vec3 u=l*inversesqrt(d2);float w=max(dot(n,u),0.)*smoothstep(.22,.66,u.z)/(1.+d2*.13);if(w<.002)continue;
  float v=0.;for(int k=0;k<7;k++){float g=float(k)*2.4;v+=clear(a,La[i].xyz+vec3(cos(g),sin(g),0.)*.36*sqrt((float(k)+.5)/7.));}c+=vec3(1.,.77,.52)*w*v*(4.1/7.);}
 for(int s=0;s<2;s++){vec3 t=vec3(s==0?hall.x+.16:hall.x+hall.z-.16,P.y,4.43),l=t-P;float d=length(l);c+=(s==0?vec3(1.,.13,.40):vec3(.08,.55,1.))*max(dot(n,l/d)*.85+.15,0.)/(1.+d*d*.09)*clear(a,t)*.85;}
 float q=0.;for(int k=0;k<10;k++){float g=.62832*float(k)+.3;vec2 e=vec2(cos(g),sin(g));float m=0.;for(int j=1;j<4;j++){float r=.13*float(j*j);m=max(m,(top(P.xy+n.xy*.17+e*r)-P.z-.02)/(r+.12));}q+=clamp(m,0.,1.6)/16.;}
 if(n.z<.5&&n.z>-.5)q+=.5*exp(-P.z*5.);c=c*(1.-.42*q)+vec3(.062,.052,.072)*(1.-.75*min(q,1.));o=vec4(sqrt(c/4.),1);}`],
        depth: [RGL_HEAD + 'layout(location=0) in vec3 p;invariant gl_Position;void main(){gl_Position=M*vec4(p,1);}', 'void main(){o=vec4(0);}'],
        world: [RGL_WORLD + 'void main(){P=p;N=n;K=m;U=l;T=t;gl_Position=M*vec4(p,1);}', `in vec3 P,N;in vec2 U,T;flat in float K;
void main(){int m=int(K+.5);vec4 t=Mt[m];vec3 a=texture(tMat,vec3(T,mod(t.w,16.))).rgb,l=texture(tLight,U).rgb;if(t.w>15.5){o=vec4(fin(t.rgb*misc.w),1);return;}
 a=a*a*t.rgb;l=l*l*4.*misc.w;vec3 V=eye.xyz-P;float d=length(V);V/=d;vec3 R=reflect(-V,N),c=a*l;float nv=max(dot(N,V),0.),g=m==0?.36:(m==3||m==4)?.42:m==11?.2:0.;
 if(g>0.&&R.z>.02){float s=(3.88-P.z)/R.z;vec2 q=P.xy+R.xy*s;float h=texture(tGrid,(q-hall.xy)/hall.zw).g;
  vec3 nn=vec3(0);vec2 y=(vec2(hall.x+.15,hall.x+hall.z-.15)-P.x)/R.x;if(y.x>0.)nn+=vec3(1.,.13,.40)*exp(-pow((P.z+R.z*y.x-4.43)*(m==0?.9:.7),2.));if(y.y>0.)nn+=vec3(.08,.55,1.)*exp(-pow((P.z+R.z*y.y-4.43)*(m==0?.9:.7),2.));
  c+=g*(.05+.75*pow(1.-nv,4.))*(vec3(1.,.8,.56)*h*1.5+nn*.8)*(.25+.75*min(dot(l,vec3(.5)),1.))*(.75+.5*texture(tMat,vec3(P.xy*.13,0.)).r);}
 vec3 f=flash.xyz-P;float d2=dot(f,f);c+=(a+.015)*vec3(1.,.66,.32)*flash.w*(max(dot(N,f*inversesqrt(d2)),0.)*.8+.2)/(1.+d2*.55);
 o=vec4(fin(haze(c,d)),1);}`],
        // A target: a board on a stake, hinged at the floor. a: x, y, facing, how far up; b: its foot, which board, how far down since hit, -; c: the hole (u, v), 1: a bullet's, 2: a knife's cut.
        board: [RGL_HEAD + `uniform sampler2D tLight;layout(location=0) in vec3 p;layout(location=3) in vec4 a;layout(location=4) in vec4 b;layout(location=5) in vec4 c;out vec2 T,Q;out vec3 P,L;flat out vec4 H;flat out float B;void main(){
 float u=p.x*.45,v=p.y*.9+.3,h=b.x+v,t=(1.-a.w)*1.5+b.z*1.35;vec3 f=vec3(sin(a.z),cos(a.z),0),r=vec3(f.y,-f.x,0);P=vec3(a.xy,0)-r*u+vec3(0,0,1)*h*cos(t)-f*h*sin(t);T=vec2(p.x*.5+.5,.5-p.y*.5);Q=vec2(u,v);B=b.y;H=c;
 vec3 l=textureLod(tLight,floorUV.xy+(a.xy+f.xy*.35-hall.xy)*floorUV.zw,0.).rgb;L=l*l*4.;gl_Position=M*vec4(P,1);}`,
            `in vec2 T,Q;in vec3 P,L;flat in vec4 H;flat in float B;void main(){vec4 s=texture(tBoard,vec3(T,B));float a=clamp((s.a-.5)/max(fwidth(s.a),.02)+.5,0.,1.);if(a<.1)discard;vec3 c=s.rgb*s.rgb;if(!gl_FrontFacing)c=vec3(.30,.21,.12)*(.7+.3*s.g);
 if(H.z>1.5){vec2 q=Q-H.xy;float d=abs(dot(q,vec2(.42,.91))+.004*sin(q.x*70.)),e=smoothstep(.2,.14,length(q));c=mix(c,vec3(.62,.46,.28),e*smoothstep(.017,.007,d));c*=1.-e*smoothstep(.006,.002,d);}
 else if(H.z>.5){float d=length(Q-H.xy);c=mix(c,vec3(.62,.46,.28),smoothstep(.034,.024,d+.007*sin(atan(Q.y-H.y,Q.x-H.x)*9.)));c*=smoothstep(.007,.013,d);}
 vec3 f=flash.xyz-P;c=c*(L*.9*misc.w+.13)+c*vec3(1.,.66,.32)*flash.w*.8/(1.+dot(f,f)*.45);o=vec4(fin(haze(c,distance(eye.xyz,P))),a);}`],
        // Painted marks and the neon: p, (u, v, glow).
        mark: [RGL_HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec3 n;out vec3 P,T;void main(){P=p;T=n;gl_Position=M*vec4(p,1);}',
            'in vec3 P,T;void main(){vec4 s=texture(tSign,T.xy);float a=s.a*(T.z>.5?1.:.82);if(a<.01)discard;vec3 c=T.z>.5?s.rgb*s.rgb*1.7*misc.w:s.rgb*s.rgb*(lightAt(P.xy)*misc.w+.05)*.9;o=vec4(fin(haze(c,distance(eye.xyz,P)))*a,T.z>.5?a*.4:a);}'],
        // Smoke, sparks, splinters, holes. a: place, size; b: colour, how solid (0: light only); c: normal (0: faces you), shape 0 soft 1 flame 2 hole 3 chip 4 cut, + its turn.
        puff: [RGL_HEAD + `layout(location=0) in vec3 p;layout(location=3) in vec4 a;layout(location=4) in vec4 b;layout(location=5) in vec4 c;out vec2 Q;flat out vec4 C;flat out float S;void main(){Q=p.xy;C=b;S=floor(c.w);float t=fract(c.w)*6.2832;vec2 q=mat2(cos(t),sin(t),-sin(t),cos(t))*p.xy*a.w;
 vec3 x=rt.xyz,y=up.xyz;if(dot(c.xyz,c.xyz)>.1){x=abs(c.z)>.9?vec3(1,0,0):normalize(cross(vec3(0,0,1),c.xyz));y=cross(c.xyz,x);}gl_Position=M*vec4(a.xyz+x*q.x+y*q.y,1);}`,
            `in vec2 Q;flat in vec4 C;flat in float S;void main(){float d=length(Q),k=S<.5?pow(max(1.-d*d,0.),2.):S<1.5?pow(max(1.-d/(.34+.66*pow(abs(cos(atan(Q.y,Q.x)*2.5)),5.)),0.),.9):S<2.5?smoothstep(1.,.5,d+.16*sin(atan(Q.y,Q.x)*7.)):S<3.5?smoothstep(1.,.8,max(abs(Q.x)*2.4,abs(Q.y))):smoothstep(1.,.4,abs(Q.y)+abs(Q.x)*22.);
 vec3 c=C.rgb;if(S>1.5&&S<2.5)c=mix(vec3(.012),c,smoothstep(.22,.42,d));o=vec4(pow(c,vec3(.4545))*k*(C.a>0.?C.a:1.),C.a*k);if(k<.004)discard;}`],
        // The light under each lamp, as the dust shows it: a cone, brightest on edge-on passes, fading down.
        cone: [RGL_HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec3 n;out vec3 P,N;out float H;void main(){vec3 c=La[gl_InstanceID].xyz;P=c+p;N=n;H=-p.z/3.9;gl_Position=gl_InstanceID<int(misc.x)?M*vec4(P,1):vec4(2,2,2,1);}',
            'in vec3 P,N;in float H;void main(){float f=pow(abs(dot(normalize(N),normalize(eye.xyz-P))),1.8)*pow(1.-H,1.7)*smoothstep(.6,2.2,distance(eye.xyz,P));o=vec4(vec3(1.,.82,.58)*f*min(.13,La[0].w*10.)*misc.w,0);}'],
        // The gun, in the camera's own space and in front of everything: a warm lamp over it, the neon either side.
        gun: [RGL_HEAD + `layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in float m;out vec3 P,N;flat out vec4 C;vec3 turn(vec3 v){float a=gunR.x,b=gunR.y,c=gunR.z;v.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*v.yz;v.xy=mat2(cos(b),sin(b),-sin(b),cos(b))*v.xy;v.xz=mat2(cos(c),sin(c),-sin(c),cos(c))*v.xz;return v;}
void main(){float g=length(n);vec3 q=p;N=turn(n/g);if(g>3.5){g-=3.;q.y-=gunO.w;}P=turn(q)+gunO.xyz;C=vec4(pow(vec3(floor(m/65536.),mod(floor(m/256.),256.),mod(m,256.))/255.,vec3(2.2)),g);gl_Position=vec4(P.x*2.*gunR.w/rt.w,P.z*2.*gunR.w/up.w,P.y*1.0202-.0404,P.y);}`,
            `in vec3 P,N;flat in vec4 C;void main(){vec3 n=normalize(N),V=normalize(-P),R=reflect(-V,n),c=C.rgb;if(C.w>2.5){o=vec4(fin(c*1.6),1);return;}float k=misc.z,F=pow(1.-max(dot(n,V),0.),4.);bool metal=C.w>1.5;
 vec3 key=vec3(1.,.82,.60)*k,pink=vec3(1.,.22,.48)*.30,cyan=vec3(.14,.58,1.)*.30;float up_=n.z*.5+.5;vec3 l=key*(max(dot(n,normalize(vec3(-.35,-.35,1.))),0.)*.8+.10*up_+.26*max(-n.y,0.))+pink*max(-n.x,0.)+cyan*max(n.x,0.)+.05;
 float st=smoothstep(.62,.80,R.z)*smoothstep(1.,.86,R.z)*smoothstep(.75,.2,abs(R.x));vec3 e=key*st*1.5+pink*pow(max(-R.x,0.),3.)*1.6+cyan*pow(max(R.x,0.),3.)*1.6+vec3(.05,.045,.06)*(R.z*.5+.5);
 c=metal?c*(l*.55+e*2.4)+F*e*.8:c*l*1.15+(e-key*st*1.2)*(.03+.16*F);vec3 f=vec3(0,.75,-.02)-P;c+=(C.rgb+.04)*vec3(1.,.64,.30)*flash.w*.5*max(dot(n,normalize(f)),0.);o=vec4(fin(c),1);}`]
    };
    const RGL_UNITS = ['tLight', 'tGrid', 'tSign', 'tMat', 'tBoard'], RGL_BOARDS = 40, RGL_PUFFS = 220, RGL_TILES = 14;

    function rglInit(G) {
        const gl = G.gl;
        pglPrograms(G, RGL_SRC, RGL_FRAG, 16 + 10 * 4 + 24 * 4 + 16 * 4, RGL_UNITS, []);
        G.want = G.at = ''; G.todo = []; G.boards = gl.createBuffer(); G.puffs = gl.createBuffer(); G.bd = new Float32Array(RGL_BOARDS * 12); G.pf = new Float32Array(RGL_PUFFS * 12);
        const quad = pglQuad(1, 1); pglMesh(G, 'board', quad); pglMesh(G, 'puff', quad);
        [['board', G.boards, G.bd], ['puff', G.puffs, G.pf]].forEach(([n, b, d]) => { gl.bindVertexArray(G.mesh[n].vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d.byteLength, gl.DYNAMIC_DRAW); [3, 4, 5].forEach((l, i) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(l, 1); }); });
        const cone = [], rings = [[0.3, 0], [0.9, -1.2], [2.1, -3.6]].map(([r, z]) => Array.from({ length: 25 }, (_, i) => { const a = i / 24 * 6.2832; return [[r * Math.cos(a), r * Math.sin(a), z], [Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0.43]]; })); pglGrid(cone, rings, 0); pglMesh(G, 'cone', cone);
        // Made once, a piece a frame: what things are made of, the boards, the signs, the guns.
        const layers = (unit, n, w, h) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture()); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 10, gl.RGBA8, w, h, n); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (G.aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 6); }, fill = (unit, list) => { gl.activeTexture(gl.TEXTURE0 + unit); list.forEach((cv, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, cv.width, cv.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, cv)); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); };
        layers(3, 5, RG_TILE, RG_TILE); layers(4, 4, 512, 1024); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.CLAMP_TO_EDGE));
        G.todo.push(mk => fill(3, rgSurfaces(mk)), mk => fill(4, rgBoards(mk)), mk => pglTex(G, 'tSign', 1, () => rgSigns(mk), false, true), () => { pglMesh(G, 'pistol', rgGunMesh('pistol')); pglMesh(G, 'smg', rgGunMesh('smg')); }, ...['pistol1', 'smg1', 'knife', 'bolt', 'boltw', 'lynx'].map(g => () => pglMesh(G, g, rgGunMesh(g))));
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, RG_ATLAS, RG_ATLAS); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        G.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    // Another place to stand in: its mesh, then its light in strips, a strip a frame.
    function rglLoad(G, w, id) {
        if (G.want === id) return;
        const gl = G.gl; let B;
        G.want = id; G.todo = G.todo.filter(f => !f.hall);
        const add = f => { f.hall = true; G.todo.push(f); };
        add(() => {
            B = rgBuild(w); G.hall = B; G.at = '';
            rglMesh(G, 'world', B.out, [[0, 3], [1, 3], [2, 1], [3, 2], [4, 2]]); rglMesh(G, 'bake', B.bake, [[0, 3], [1, 3], [2, 1], [3, 2]]); pglMesh(G, 'mark', rgMarks(w));
            gl.activeTexture(gl.TEXTURE1); if (!G.tex.tGrid) { G.tex.tGrid = gl.createTexture(); } gl.bindTexture(gl.TEXTURE_2D, G.tex.tGrid); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, B.gw, B.gh, 0, gl.RG, gl.UNSIGNED_BYTE, B.grid); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
        });
        for (let i = 0; i < RGL_TILES; i++) add(() => {
            rglBlock(G, null, B, 1, 1);
            gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo); gl.viewport(0, 0, RG_ATLAS, RG_ATLAS); gl.enable(gl.SCISSOR_TEST); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.colorMask(true, true, true, true);
            const h = Math.ceil(Math.min(RG_ATLAS, B.used) / RGL_TILES); gl.scissor(0, i * h, RG_ATLAS, h); gl.useProgram(G.prog.bake.p); gl.bindVertexArray(G.mesh.bake.vao); gl.drawArrays(gl.TRIANGLES, 0, G.mesh.bake.n);
            gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); if (i === RGL_TILES - 1) G.at = id;
        });
    }
    function rglMesh(G, name, verts, attrs) {
        const gl = G.gl, m = G.mesh[name] || (G.mesh[name] = { vao: gl.createVertexArray(), vbo: gl.createBuffer() }), size = attrs.reduce((s, a) => s + a[1], 0);
        gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
        let at = 0; attrs.forEach(([l, n]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, size * 4, at * 4); at += n; });
        gl.bindVertexArray(null); m.n = verts.length / size;
    }
    // The frame block. cam: { eye, yaw, pitch, roll, spin, focal (px), flash, gun: { o, r, focal, light }, dim }; spin: [x, y, a], all of it turned by a about a level axis: head over heels.
    function rglBlock(G, cam, B, cw, ch, k = 1) {
        const D = G.data, gl = G.gl, put = (i, v) => D.set(v, 16 + i * 4);
        if (cam) {
            const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), cr = Math.cos(cam.roll || 0), sr = Math.sin(cam.roll || 0), r0 = [cy, -sy, 0], u0 = [-sy * sp, -cy * sp, cp], [ax, ay, turn] = cam.spin || [0, 0, 0], ct = Math.cos(turn), st = Math.sin(turn), over = v => { const q = (v[0] * ax + v[1] * ay) * (1 - ct); return turn ? [v[0] * ct + ay * v[2] * st + ax * q, v[1] * ct - ax * v[2] * st + ay * q, v[2] * ct + (ax * v[1] - ay * v[0]) * st] : v; }, f = over([sy * cp, cy * cp, sp]), r = over(r0.map((v, i) => v * cr + u0[i] * sr)), u = over(u0.map((v, i) => v * cr - r0[i] * sr)), F = cam.focal * k, a = 2 * F / cw, b = 2 * F / ch, n = B.near, z = B.reach, c = (z + n) / (z - n), d = -2 * z * n / (z - n), dot = v => v[0] * cam.eye[0] + v[1] * cam.eye[1] + v[2] * cam.eye[2];
            for (let i = 0; i < 3; i++) D.set([r[i] * a, u[i] * b, f[i] * c, f[i]], i * 4);
            D.set([-dot(r) * a, -dot(u) * b, -dot(f) * c + d, -dot(f)], 12);
            put(0, [...cam.eye, cam.time || 0]); put(1, [...r, cw]); put(2, [...u, ch]); put(3, [...f, F]); put(4, cam.flash || [0, 0, -9, 0]);
            const g = cam.gun; if (g) { put(7, [...g.o, g.slide || 0]); put(8, [...g.r, g.focal * k]); }
        }
        put(5, B.box); put(6, B.floor); put(9, [B.lamps.length, 1.08, cam && cam.gun ? cam.gun.light : 1, cam && cam.dim !== undefined ? cam.dim : 1]);
        B.lamps.forEach((l, i) => put(10 + i, [...l, i ? 0 : B.haze]));
        RG_MAT.forEach(([hex, t], i) => put(34 + i, [...pglRgb(hex).map(v => v * (t > 15 ? (i === 8 ? 2.4 : 1.7) : 1)), t]));
        gl.bindBuffer(gl.UNIFORM_BUFFER, G.ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, D); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, G.ubo);
    }

    // Draws a frame. true: drawn; false: still being made, call again; null: cannot (no picture without WebGL2).
    // view: { W, H, dpr, late, makeCanvas }; boards, puffs: rows of 12 numbers, as their programs read them. cam.port: only this
    // square of it (x, y, side) is looked at, through a scope.
    function rglDraw(G, view, cam, boards, puffs, gun) {
        if (!G || G.lost || G.bad) return null;
        const gl = G.gl;
        if (!pglReady(G)) { if (G.todo.length && !G.todo[0].hall) rglStep(G, view); return G.bad ? null : false; }
        if (G.todo.length) rglStep(G, view);
        if (G.at !== G.want || !G.at || G.bad) return G.bad ? null : false;
        const [cw, ch, timed] = pglFit(G, view.W, view.H, view.dpr, view.late), k = cw / view.W, use = (p, m) => { gl.useProgram(G.prog[p].p); gl.bindVertexArray(G.mesh[m].vao); }, tris = m => gl.drawArrays(gl.TRIANGLES, 0, G.mesh[m].n);
        rglBlock(G, cam, G.hall, cw, ch, k);
        gl.bindBuffer(gl.ARRAY_BUFFER, G.boards); boards.slice(0, RGL_BOARDS).forEach((b, i) => G.bd.set(b, i * 12)); gl.bufferSubData(gl.ARRAY_BUFFER, 0, G.bd);
        gl.bindBuffer(gl.ARRAY_BUFFER, G.puffs); puffs.slice(-RGL_PUFFS).forEach((b, i) => G.pf.set(b, i * 12)); gl.bufferSubData(gl.ARRAY_BUFFER, 0, G.pf);
        gl.viewport(0, 0, cw, ch); gl.colorMask(true, true, true, true); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const port = cam.port && cam.port.map(v => Math.round(v * k)); if (port) { gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.max(0, port[0]), Math.max(0, ch - port[1] - port[2]), port[2], port[2]); }
        gl.colorMask(true, true, true, false); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND);
        gl.colorMask(false, false, false, false); use('depth', 'world'); tris('world'); gl.colorMask(true, true, true, false); gl.depthMask(false); use('world', 'world'); tris('world'); gl.depthMask(true);
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); use('board', 'board'); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.min(boards.length, RGL_BOARDS)); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        use('mark', 'mark'); tris('mark');
        if (!port) { use('cone', 'cone'); gl.drawArraysInstanced(gl.TRIANGLES, 0, G.mesh.cone.n, G.hall.lamps.length); }
        gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -2); use('puff', 'puff'); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.min(puffs.length, RGL_PUFFS)); gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.disable(gl.BLEND); gl.depthMask(true);
        if (gun) { gl.clear(gl.DEPTH_BUFFER_BIT); use('gun', gun); tris(gun); }
        // The knife hand: the gun's program again, at its own place.
        if (cam.blade) { G.data.set([...cam.blade.o, 0, ...cam.blade.r], 44); gl.bufferSubData(gl.UNIFORM_BUFFER, 176, G.data, 44, 7); use('gun', 'knife'); tris('knife'); }
        gl.disable(gl.SCISSOR_TEST); gl.bindVertexArray(null);
        if (timed) gl.endQuery(G.timer.TIME_ELAPSED_EXT);
        return true;
    }
    function rglStep(G, view) { try { G.todo.shift()(view.makeCanvas); } catch (e) { G.bad = true; console.warn('Range:', e); } }

'use strict';
/* 턴테이블.
   판과 톤암, 버튼은 미리 그려 둔 그림이고(빛 세 가지: 실내빛, 햇빛, 밤 램프),
   LP 홈의 반짝임, 돌아가는 라벨, 톤암 그림자는 여기서 실시간으로 그림.
   모든 길이는 화면 너비를 1로 놓고 셈. */
const Deck = (() => {
  const C = [.446, .640], P = [.893, .232], RV = .404, TIP = [-.03582, .62974]; // 판 가운데, 톤암 축, 판 반지름, 바늘 자리
  const OUT = .386, IN = .180, REST = -5 * Math.PI / 180; // 첫 곡 시작, 마지막 곡 끝, 톤암 쉬는 각도
  const SRC = { da: 'img/deck-a.webp', db: 'img/deck-b.webp', dc: 'img/deck-c.webp', arm: 'img/arm.png', shape: 'img/arm-shape.png' };
  const still = matchMedia('(prefers-reduced-motion:reduce)');

  const VS = 'attribute vec2 a;uniform vec2 S;varying vec2 p;void main(){p=vec2(a.x*.5+.5,(.5-a.y*.5)*S.y);gl_Position=vec4(a,0.,1.);}';
  const FS = `precision highp float;varying vec2 p;
uniform sampler2D da,db,dc,arm,shape,c0,c1,band;
uniform vec2 S;uniform float oy,ky,night,rot,th,lift,rec,look,mixc,lamp,sun;uniform vec3 press,floorc;
const vec2 C=vec2(.446,.640),P=vec2(.893,.232);const float RV=.404,RL=.146;
float h1(float x){return fract(sin(x*127.1)*43758.5453);}
float h2(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
float n2(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
vec3 dec(vec2 uv){vec3 t=vec3(texture2D(da,uv).r,texture2D(db,uv).r,texture2D(dc,uv).r);return pow(t,vec3(2.2))*1.25;}
// 아무것도 없는 평평한 자리의 밝기 (실내빛, 햇빛, 램프)
float lampAt(vec2 q){vec3 d=vec3(1.15,-.21,.62)-vec3(q,0.);float d2=dot(d,d);float z=.62/sqrt(d2);return .74*z*(.95/(d2+.10))*smoothstep(-.1,.5,z)+.012;}
vec3 flatAt(vec2 q){return vec3(.684,.541,lampAt(q));}
// 창으로 드는 햇빛: 비스듬한 창틀 그림자
float win(vec2 q){float a=-.60;q-=vec2(.30+sun*.16,.50);q=vec2(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a));q.x+=q.y*.16;float e=.016+.012*smoothstep(-.6,.8,q.y);
 float o=smoothstep(-.34-e,-.34+e,q.x)*smoothstep(.34+e,.34-e,q.x)*smoothstep(-1.2,-1.1,q.y)*smoothstep(.98+e*2.,.98-e*2.,q.y);
 float m=smoothstep(.016-e*.6,.016+e,abs(q.x));float y=abs(fract(q.y/.46+.5)-.5)*.46;m*=smoothstep(.013-e*.6,.013+e,y);return o*m;}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
vec3 pic(vec2 uv){return lin(mix(texture2D(c0,uv).rgb,texture2D(c1,uv).rgb,mixc));}
float wedge(vec2 R,vec2 T,vec2 q,vec2 dir,float z,float k,float j){vec3 l=normalize(vec3(dir,z)),v=normalize(vec3(-q*.55,1.));vec3 h=normalize(l+v);float t=dot(h.xy,T)+j;float r=dot(h.xy,R);return exp(-t*t*k)*(.30+.70*smoothstep(.0,.34,abs(r)));}
void main(){
 vec2 s=vec2(p.x,p.y-oy),kq=vec2(p.x,p.y-ky);vec3 F=flatAt(s),ra=vec3(1.);float Fz=F.z;F.z=F.z/(1.+.95*F.z)*1.45;
 // 판과 버튼 그림을 평평한 자리에 대한 비율로 읽어서 얹기
 vec3 inS=vec3(vec2(smoothstep(1.095,1.075,s.y)),smoothstep(1.097,1.0,s.y));if(s.y<1.1){ra=mix(vec3(1.),dec(vec2(s.x,max(s.y,.002)/1.397436))/flatAt(vec2(s.x,max(s.y,.0))),inS);}
 float kw=smoothstep(0.,.045,kq.y)*smoothstep(.2949,.25,kq.y);
 if(kw>0.){vec2 g=kq;float d=1.;vec3 kx=vec3(.268,.5,.732),kr=vec3(.062,.0935,.062);
  for(int i=0;i<3;i++){float x=i==0?kx.x:i==1?kx.y:kx.z,r=i==0?kr.x:i==1?kr.y:kr.z,pr=i==0?press.x:i==1?press.y:press.z;vec2 o=vec2(x,.1475);float e=length(kq-o);if(e<r+.002){g=o+(kq-o)*(1.+.035*pr);d=(1.-.13*pr-.10*pr*smoothstep(r*.5,r,e))*(1.+1.05*night*smoothstep(r,r-.006,e));}}
  vec3 k=dec(vec2(g.x,(1.102564+g.y)/1.397436))/flatAt(g)*d;ra=mix(ra,k,kw);}
 float low=smoothstep(oy+1.03,oy+1.40,p.y);
 float g=mix(mix(.17,1.,win(s)),.80,low);
 // 빛의 세기와 색: 낮과 밤
 vec3 wA=mix(vec3(.752,.730,.694),vec3(.040,.041,.046),night),wB=vec3(.643,.615,.556)*(1.-night),wC=vec3(.50,.385,.275)*night;
 // 톤암 자리와 그림자
 float cs=cos(th),sn=sin(th);vec2 q=s-C;float r=length(q)/mix(1.22,1.,rec);
 float on=step(r,RV)*rec,ht=mix(.098,.057,step(length(q),RV+.006))+lift*.055;
 vec2 rel=s-P;
 #define ARM(v) (vec2((P.x+(v).x*cs+(v).y*sn-.76)/.24,(P.y-(v).x*sn+(v).y*cs-.0393)/.900))
 vec2 o1=vec2(.63,.695)*ht,o2=(s-vec2(1.15,-.21))/.62*ht;vec2 u1=ARM(rel-o1),u2=ARM(rel-o2),u3=ARM(rel-vec2(.006,.010)*(1.+lift*2.));
 float s1=texture2D(shape,u1).g,s2=texture2D(shape,u2).g,s3=texture2D(shape,u3).b;
 float in1=step(0.,u1.x)*step(u1.x,1.)*step(u1.y,1.),in2=step(0.,u2.x)*step(u2.x,1.)*step(u2.y,1.);s1*=in1;s2*=in2;s3*=step(0.,u3.x)*step(u3.y,1.);
 vec3 L=vec3(1.-s3*.30,(1.-s1*.92)*g,1.-s2*.88);
 vec3 col=wA*F.x*ra.x*L.x+wB*F.y*ra.y*L.y+wC*F.z*ra.z*L.z;
 // 스트로보 램프: 노래가 나오면 켜짐
 vec2 lq=s-vec2(.070,1.012);float ld=length(lq);
 vec3 hot=vec3(1.,.17,.035);float day=1.-night,lm=smoothstep(.0165,.011,ld);col=mix(col,vec3(.86,.105,.012),lm*lamp*.93*day);col*=mix(vec3(1.),vec3(1.02,.60,.36),exp(-ld*17.)*.85*lamp*day*(1.-lm)*(1.-step(length(q),RV)));
 col+=hot*lamp*(lm*(.95*night+.42*exp(-ld*ld*22000.))+exp(-ld*21.)*.20*night*(1.-step(length(q),RV)));
 float rim=smoothstep(.4335,.4315,length(q))*smoothstep(.4115,.4135,length(q));col*=mix(vec3(1.),vec3(1.03,.50,.26),rim*exp(-ld*8.)*lamp*day);col+=hot*lamp*rim*exp(-ld*9.)*ra.x*1.25*night;
 // 고무 매트 (판이 없을 때)
 float R0=length(q);
 if(R0<.4095&&rec<1.){float rb=.5+.5*sin(R0*560.);vec3 m=(wA*(.020+.012*rb)+wB*g*(.022+.018*rb)*L.y+wC*F.z*(.020+.016*rb)*L.z);m*=smoothstep(.4095,.404,R0)*.6+.4;float hole=smoothstep(.0075,.0065,R0);col=mix(m,col,hole);}
 if(on>0.){
  vec2 qq=q/mix(1.22,1.,rec);float ph=atan(qq.y,qq.x);vec2 R=qq/max(r,1e-4),T=vec2(-R.y,R.x);float cr=cos(rot),sr=sin(rot);vec2 lr=vec2(qq.x*cr+qq.y*sr,-qq.x*sr+qq.y*cr);float pr=atan(lr.y,lr.x);
  vec4 bd=texture2D(band,vec2(clamp((r-.12)/(RV-.12),0.,1.),.5));float gap=bd.r;
  float groove=smoothstep(.1725,.1745,r)*smoothstep(.3925,.3905,r);gap=max(gap*groove,1.-groove);
  float fine=n1(r*560.)*.6+n1(r*1150.)*.4,loud=n1(r*150.)*.5+n1(r*52.+7.)*.5;
  vec2 cp=vec2(cos(pr),sin(pr));float wob=(n2(vec2(r*46.,9.)+cp*1.7)-.5)*.055+(n2(vec2(r*9.,3.)+cp*1.1)-.5)*.05;
  float j=wob*groove*(1.-gap);float k=mix(95.,520.,gap);
  float tex=mix(.42+.75*fine*(.45+.8*loud),1.15,gap);
  vec2 d1=normalize(vec2(-.62,-.70)),d2=vec2(.86,-.42),d3=normalize(vec2(1.15,-.21)-C-q*.6);
  float w1=wedge(R,T,qq,d1,1.05,k,j),w2=wedge(R,T,qq,d2,1.5,k*1.5,j*1.2),w3=wedge(R,T,qq,d3,.95,k*.9,j);
  float w1b=wedge(R,T,qq,d1,1.05,k*.16,j*.5);
  vec3 sp=wA*(w1*.30+w1b*.055+w2*.16)*L.x+wB*g*(w1*.62+w1b*.05)*L.y+wC*min(F.z,1.3)*(w3*.95+.04)*L.z;
  // 홈에서 갈라지는 아주 옅은 무지갯빛
  vec3 ir=.5+.5*cos(6.283*(vec3(0.,.33,.67)+dot(T,mix(d1,d3,night))*5.+r*3.));sp*=mix(vec3(1.),ir*1.35+.32,.115*groove);
  float light=dot(wA*F.x*L.x+wB*F.y*L.y+wC*min(F.z,1.1)*L.z,vec3(.333));
  vec3 black=vec3(.0062,.0060,.0062)*(wA*1.1+wB*g*1.2*L.y+wC*F.z*1.2*L.z)+sp*tex*.62;
  vec3 v=black;
  if(look>0.){vec3 im=pic(clamp(lr/RV*.5+.5,0.,1.))*(wA*F.x*L.x+wB*F.y*L.y*1.02+wC*min(F.z,1.1)*1.9*L.z)*1.12;im*=mix(.80+.22*fine,1.02,gap);v=mix(v,im+sp*tex*.20,look);}
  // 가장자리 둥근 테
  float e=smoothstep(.0075,0.,RV-r);v+=(wA*.10+wB*g*.22*max(0.,dot(R,d1))+wC*.4*max(0.,dot(R,d3))*min(F.z,1.))*e*(.25+.75*max(0.,dot(R,mix(d1,d3,night))));
  // 라벨
  float lb=smoothstep(RL+.0011,RL-.0011,r)*(1.-look);
  if(lb>0.||look>0.){vec3 im=pic(clamp(lr/RL*.5+.5,0.,1.));vec3 li=(wA*F.x*L.x+wB*F.y*L.y+wC*min(F.z,1.1)*1.9*L.z)*1.12;im=im*li*(.94+.06*n2(lr*900.));im+=sp*.05;
   float ring=smoothstep(.0011,.0,abs(r-.0535))*.5;im*=1.-ring*.35;im+=li*ring*.05*max(0.,dot(R,d1));im*=1.-.28*smoothstep(RL-.004,RL,r);v=mix(v,im,lb);
   v*=1.-.0*lb;}
  float hole=smoothstep(.0085,.0070,r);v*=1.-.75*smoothstep(.013,.0075,r);
  float edge=smoothstep(RV,RV-.0015,r)*rec;col=mix(col,v,edge*(1.-hole)+hole*0.);
  if(hole>0.)col=mix(col,(wA*.55+wB*g*.8+wC*F.z*.8)*(ra.x+.35)*.9,hole*smoothstep(.0066,.0058,r));
 }
 // 톤암
 vec2 ua=ARM(rel);if(ua.x>0.&&ua.x<1.&&ua.y>0.&&ua.y<1.){float al=texture2D(shape,ua).r;if(al>.003){vec3 t=pow(texture2D(arm,ua).rgb,vec3(2.2))*1.6;float lz=lampAt(s)/max(lampAt(P+vec2(0.,.3)),.01);
  vec3 a=wA*1.06*t.x+wB*mix(.35,1.,g)*t.y+wC*t.z*mix(1.,lz,.5)*1.15+hot*lamp*.0;col=mix(col,a,al);}}
 // 아래로 갈수록 목록 배경색과 이어지게
 vec3 rw=ra.x*wA*.684+ra.y*wB*.42+ra.z*wC*lampAt(vec2(.5,.15));vec3 rf=wA*.684+wB*.42+wC*lampAt(vec2(.5,.15));
 col=mix(col,floorc*rw/rf,low);
 col=col/(1.+max(col-.86,0.)*.9);col=pow(clamp(col,0.,1.),vec3(1./2.2));col+=(h2(gl_FragCoord.xy*.37)-.5)*mix(.014,.012,night);gl_FragColor=vec4(col,1.);}`;

  let cv, gl, pr, U = {}, tex = {}, imgs, ok = false, raf = 0, last = 0, full = true, W = 1, H = 1;
  let covers = [null, null], front = 0, bandPx = new Uint8Array(512 * 4);
  const s = { oy: .06, ky: 1.6, night: 0, rot: 0, spin: 0, th: REST, lift: 0, rec: 0, look: 0, mixc: 0, lamp: 0, sun: 0, press: [0, 0, 0] };
  const to = { night: 0, spin: 0, th: REST, lift: 0, rec: 0, look: 0, lamp: 0, sun: 0, press: [0, 0, 0] };
  const FLOOR = [[225, 222, 215], [28, 25, 22]].map(c => c.map(v => Math.pow(v / 255, 2.2)));
  let hold = false, hopT = 0;

  const load = async src => { const i = new Image(); i.src = src; await i.decode(); return i; };
  function texture(img) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    if (img instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 512, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, img); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  const blank = () => { const c = document.createElement('canvas'); c.width = c.height = 4; const x = c.getContext('2d'); x.fillStyle = '#b9b2a4'; x.fillRect(0, 0, 4, 4); return c; };
  function setup() {
    pr = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(pr, o); }
    gl.linkProgram(pr); gl.useProgram(pr); U = {};
    for (const n of ['S', 'oy', 'ky', 'night', 'rot', 'th', 'lift', 'rec', 'look', 'mixc', 'lamp', 'sun', 'press', 'floorc', 'da', 'db', 'dc', 'arm', 'shape', 'c0', 'c1', 'band']) U[n] = gl.getUniformLocation(pr, n);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    tex = {}; for (const k in imgs) tex[k] = texture(imgs[k]);
    tex.c0 = texture(covers[0] || blank()); tex.c1 = texture(covers[1] || blank()); tex.band = texture(bandPx); ok = true; full = true;
  }
  function draw() {
    if (!ok || gl.isContextLost()) return;
    gl.viewport(0, 0, cv.width, cv.height);
    if (full) gl.disable(gl.SCISSOR_TEST);
    else { const u = cv.width, top = Math.floor((s.oy + .19) * u), h = Math.ceil(.90 * u); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, cv.height - top - h, u, h); } // 돌아가는 판 자리만 다시 그림
    ['da', 'db', 'dc', 'arm', 'shape', 'c0', 'c1', 'band'].forEach((k, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[k]); gl.uniform1i(U[k], i); });
    gl.uniform2f(U.S, 1, H / W);
    for (const k of ['oy', 'ky', 'night', 'rot', 'th', 'lift', 'rec', 'look', 'mixc', 'lamp', 'sun']) gl.uniform1f(U[k], s[k]);
    gl.uniform3fv(U.press, s.press); gl.uniform3fv(U.floorc, FLOOR[0].map((v, i) => v + (FLOOR[1][i] - v) * s.night));
    gl.drawArrays(gl.TRIANGLES, 0, 3); full = false;
  }
  function tick(t) {
    raf = 0; const dt = Math.min(.05, (t - last) / 1000); if (dt < .012) { raf = requestAnimationFrame(tick); return; }
    last = t; let mv = false;
    const go = (a, b, k, e = .0008) => { const d = b - a; if (Math.abs(d) < e) return b; mv = true; full = true; return a + d * (1 - Math.exp(-dt * k)); };
    for (const [k, v] of [['night', 4], ['rec', 3.6], ['look', 5], ['lamp', 7], ['sun', .6]]) s[k] = go(s[k], to[k], v);
    s.mixc = go(s.mixc, front, 4.5); s.press = s.press.map((v, i) => go(v, to.press[i], 26, .01));
    if (Math.abs(s.spin - to.spin) > .01) mv = true; s.spin += (to.spin - s.spin) * (1 - Math.exp(-dt * (to.spin ? 2.2 : 1.7))); if (Math.abs(s.spin) < .012 && !to.spin) s.spin = 0;
    if (!still.matches) s.rot = (s.rot + s.spin * dt * 3.4907) % (Math.PI * 2); // 33과 1/3 회전
    // 톤암: 멀리 갈 때는 들어서 옮기고 내려놓음
    const far = Math.abs(to.th - s.th); if (hold) { s.th = go(s.th, to.th, 28, .0002); s.lift = go(s.lift, 1, 14); hopT = .25; }
    else if (far > .02) { hopT = .22; s.lift = go(s.lift, 1, 9); if (s.lift > .55) { const v = Math.max(-1.15, Math.min(1.15, (to.th - s.th) * 4.2)); s.th += v * dt; } mv = full = true; }
    else { s.th = go(s.th, to.th, 5, .00004); hopT -= dt; if (hopT > 0) { mv = true; } else s.lift = go(s.lift, to.lift, 6); }
    draw(); onMove && onMove();
    if ((mv || s.spin) && !document.hidden && seen) raf = requestAnimationFrame(tick);
  }
  let seen = true, onMove = null;
  function kick() { full = true; if (!raf && ok) { last = performance.now() - 16; raf = requestAnimationFrame(tick); } }
  function tipAt(th) { const c = Math.cos(th), n = Math.sin(th); return [P[0] + TIP[0] * c - TIP[1] * n, P[1] + TIP[0] * n + TIP[1] * c]; }
  const radAt = th => { const [x, y] = tipAt(th); return Math.hypot(x - C[0], y - C[1]); };
  function angFor(r) { let a = 0, b = .62; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (radAt(m) > r) a = m; else b = m; } return a; }

  return {
    async start(canvas) {
      cv = canvas; gl = cv.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
      if (!gl) throw new Error('no webgl');
      const ks = Object.keys(SRC), im = await Promise.all(ks.map(k => load(SRC[k]))); imgs = {}; ks.forEach((k, i) => { imgs[k] = im[i]; });
      setup();
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ok = false; });
      cv.addEventListener('webglcontextrestored', () => { setup(); kick(); });
      new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) kick(); }).observe(cv);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); }); this.size(); kick();
    },
    /* 화면 크기, 판 위쪽 여백, 버튼 띠 자리 (px) */
    size(oy, ky) {
      if (!cv) return;
      if (oy !== undefined) { W = cv.clientWidth || 1; H = cv.clientHeight || 1; s.oy = oy / W; s.ky = ky / W; const r = Math.min(2.5, devicePixelRatio || 1), w = Math.min(1200, Math.round(W * r)), h = Math.round(w * H / W); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }
      kick();
    },
    cover(img) {
      front = 1 - front; covers[front] = img;
      if (ok) { const k = 'c' + front; gl.activeTexture(gl.TEXTURE5 + front); gl.deleteTexture(tex[k]); tex[k] = texture(img); if (!s.rec) s.mixc = front; } kick();
    },
    /* 곡 길이대로 판에 띠 나누기: [0..1] 경계 목록 */
    bands(edges) {
      bandPx.fill(0); const px = r => (r - .12) / (RV - .12) * 511;
      if (edges.length <= 60) for (const e of edges) { const c = px(OUT + (IN - OUT) * e); for (let i = Math.floor(c - 1); i <= Math.ceil(c + 1); i++) if (i >= 0 && i < 512) bandPx[i * 4] = Math.max(bandPx[i * 4], 255 * Math.max(0, 1 - Math.abs(i - c) / 1.5)); }
      if (ok) { gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, tex.band); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 512, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, bandPx); } kick();
    },
    needle(p) { if (!hold) { const n = p === null ? REST : angFor(OUT + (IN - OUT) * Math.max(0, Math.min(1, p))); if (Math.abs(n - to.th) > .00005) { to.th = n; to.sun = p || 0; if (!raf) kick(); } } },
    grab(on) { hold = on; kick(); },
    /* 손가락 자리(판 기준 0..1 좌표)로 톤암을 옮기고, 가리키는 플리 위치를 돌려줌. 판 밖이면 null */
    drag(x, y) {
      const a = Math.atan2(y - P[1], x - P[0]) - Math.atan2(TIP[1], TIP[0]); to.th = Math.max(REST, Math.min(angFor(IN), a)); kick();
      const r = radAt(to.th); return r > RV + .01 ? null : Math.max(0, Math.min(1, (r - OUT) / (IN - OUT)));
    },
    tip: () => { const [x, y] = tipAt(s.th); return [x * W, (y + s.oy) * W, s.th]; },
    onMove(f) { onMove = f; },
    mood({ playing, song, night, look }) {
      if (playing !== undefined) { to.spin = playing ? 1 : 0; to.lamp = playing ? 1 : 0; }
      if (song !== undefined) to.rec = song ? 1 : 0;
      if (night !== undefined) to.night = night ? 1 : 0;
      if (look !== undefined) to.look = look ? 1 : 0;
      kick();
    },
    now(k) { s[k] = to[k]; },
    press(i, on) { to.press[i] = on ? 1 : 0; kick(); },
  };
})();

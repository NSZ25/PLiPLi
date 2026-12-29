'use strict';
/* 턴테이블.
   판과 톤암, 버튼은 미리 그려 둔 그림이고(빛 세 가지: 실내빛, 햇빛, 밤 램프),
   LP 홈의 반짝임, 돌아가는 라벨, 톤암 그림자는 여기서 실시간으로 그림.
   모든 길이는 화면 너비를 1로 놓고 셈. */
const Deck = (() => {
  const C = [.446, .640], P = [.893, .232], RV = .404, TIP = [-.03582, .62974]; // 판 가운데, 톤암 축, 판 반지름, 바늘 자리
  const OUT = .386, IN = .180, REST = -5 * Math.PI / 180; // 첫 곡 시작, 마지막 곡 끝, 톤암 쉬는 각도
  const SRC = { da: 'img/desk-a.webp', db: 'img/desk-b.webp', dc: 'img/desk-c.webp', arm: 'img/arm.png', shape: 'img/arm-shape.png' };
  const still = matchMedia('(prefers-reduced-motion:reduce)');

  const VS = 'attribute vec2 a;uniform vec4 S;varying vec2 p;void main(){p=vec2(mix(S.x,S.y,a.x*.5+.5),mix(S.z,S.w,.5-a.y*.5));gl_Position=vec4(a,0.,1.);}';
  const FS = `precision highp float;varying vec2 p;
uniform sampler2D da,db,dc,arm,shape,c0,c1,band,lit;
uniform vec4 LB;uniform vec3 NA,NC,NM;uniform float pool;uniform float fx,oy,ky,night,rot,th,lift,rec,look,mixc,lamp,sun,pit;uniform vec3 press,floorc;
const vec2 C=vec2(.446,.640),P=vec2(.893,.232);const float RV=.404,RL=.146;
float h1(float x){return fract(sin(x*127.1)*43758.5453);}
float h2(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
float n2(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
vec3 dec(vec2 uv){vec3 t=vec3(texture2D(da,uv).r,texture2D(db,uv).r,texture2D(dc,uv).r);return pow(t,vec3(2.2))*1.25;}
// 아무것도 없는 평평한 자리의 밝기 (실내빛, 햇빛, 램프)
float lampAt(vec2 q){vec3 d=vec3(1.15,-.21,.62)-vec3(q,0.);float d2=dot(d,d);float z=.62/sqrt(d2);return .74*z*(.95/(d2+.10))*smoothstep(-.1,.5,z)+.012;}
vec3 flatAt(vec2 q){return vec3(.684,.541,lampAt(q));}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
vec3 pic(vec2 uv){return lin(mix(texture2D(c0,uv).rgb,texture2D(c1,uv).rgb,mixc));}
float wedge(vec2 R,vec2 T,vec2 q,vec2 dir,float z,float k,float j){vec3 l=normalize(vec3(dir,z)),v=normalize(vec3(-q*.55,1.));vec3 h=normalize(l+v);float t=dot(h.xy,T)+j;float r=dot(h.xy,R);return exp(-t*t*k)*(.30+.70*smoothstep(.0,.34,abs(r)));}
float box(vec2 q,vec2 b,float r){vec2 d=abs(q)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
/* 피치 막대: 눈금, 홈, 손잡이를 평평한 자리에 대한 비율(실내빛, 햇빛, 램프)로 얹음 */
vec3 fader(vec2 s,vec3 ra){
 vec2 q=s-vec2(.936,.900);float a=.0011;
 // 인쇄한 눈금: 0.05배마다 하나, 가운데는 길게
 float ty=abs(q.y),k=floor(ty/.0245+.5);if(k<6.5){float w=k<.5?.0185:.0105;float d=box(q-vec2(-.0405+w*.5-.0092,sign(q.y)*k*.0245),vec2(w*.5,k<.5?.00125:.00085),.0004);ra*=1.-.58*smoothstep(a,-a,d);}
 // 파인 홈
 float g=box(q,vec2(.0036,.1640),.0036);ra=mix(ra,ra*mix(vec3(.055,.030,.040),vec3(.16,.34,.20),smoothstep(-.001,.0036,q.x+q.y*.02)*.8),smoothstep(a,-a,g));ra*=1.+vec3(.05,.20,.16)*smoothstep(.0022,.0,abs(g-.0016))*step(0.,q.x);
 // 손잡이
 vec2 c=q-vec2(0.,-pit*.147),hb=vec2(.0335,.0168);
 float s1=box(c-vec2(.0125,.0140),hb,.006),s2=box(c-vec2(-.0085,.0165),hb,.006),s0=box(c-vec2(.001,.002),hb+.002,.006);
 ra.y*=1.-.90*smoothstep(.0055,-.0050,s1);ra.z*=1.-.80*smoothstep(.0080,-.0065,s2);ra*=1.-.42*smoothstep(.0085,-.002,s0);
 float d=box(c,hb,.0042),m=smoothstep(a,-a,d);
 if(m>0.){float v=c.y/hb.y,u=c.x/hb.x,ed=smoothstep(-.0052,-.0006,d);vec2 nb=normalize(vec2(c.x*.35,c.y)+1e-5);
  // 가운데로 오목한 윗면, 미끄러지지 않게 파 놓은 줄, 둥근 모서리
  float rib=abs(v)>.24?sin(v*hb.y*2100.):0.;vec3 n=normalize(vec3(nb.x*ed*1.3+u*.05,nb.y*ed*1.3-v*.42*(1.-ed)+rib*.30*(1.-ed),1.));
  vec3 l1=normalize(vec3(-.62,-.70,.95)),l2=normalize(vec3(.60,-.75,.62));float d1=max(0.,dot(n,l1)),d2=max(0.,dot(n,l2));
  float h1=pow(max(0.,dot(n,normalize(l1+vec3(0.,0.,1.)))),46.),h2=pow(max(0.,dot(n,normalize(l2+vec3(0.,0.,1.)))),40.);
  vec3 cap=vec3(.062+.030*n.z,.052+.075*d1+.30*h1,.050+.10*d2+.42*h2)*(1.-.10*ed);
  float ln=smoothstep(.00165+a,.00165-a,abs(c.y))*smoothstep(.0305,.0295,abs(c.x));cap=mix(cap,vec3(1.02,1.06,1.10),ln);
  ra=mix(ra,cap,m);}
 return ra;}
void main(){
 vec2 s=vec2(p.x,p.y-oy),kq=vec2(p.x,p.y-ky);vec3 F=flatAt(s),ra=vec3(1.);F.z=F.z/(1.+.95*F.z)*1.45;
 // 판과 버튼 그림을 평평한 자리에 대한 비율로 읽어서 얹기
 vec3 inS=vec3(vec2(smoothstep(1.095,1.075,s.y)),smoothstep(1.097,1.0,s.y));if(s.y<1.1&&s.x>-.178&&s.x<1.178){vec2 e=vec2(smoothstep(-.178,-.10,s.x)*smoothstep(1.178,1.10,s.x),0.);ra=mix(vec3(1.),dec(vec2((s.x+.18)/1.359829,max(s.y,.002)/1.397436))/flatAt(vec2(s.x,max(s.y,.0))),inS*e.x);}
 float kw=smoothstep(0.,.045,kq.y)*smoothstep(.2949,.25,kq.y)*smoothstep(0.,.05,kq.x)*smoothstep(1.,.95,kq.x);
 if(kw>0.){vec2 g=kq;float d=1.;vec3 kx=vec3(.268,.5,.732),kr=vec3(.062,.0935,.062);
  for(int i=0;i<3;i++){float x=i==0?kx.x:i==1?kx.y:kx.z,r=i==0?kr.x:i==1?kr.y:kr.z,pr=i==0?press.x:i==1?press.y:press.z;vec2 o=vec2(x,.1475);float e=length(kq-o);if(e<r+.002){g=o+(kq-o)*(1.+.035*pr);d=(1.-.13*pr-.10*pr*smoothstep(r*.5,r,e))*(1.+1.05*night*smoothstep(r,r-.006,e));}}
  vec3 k=dec(vec2((g.x+.18)/1.359829,(1.102564+g.y)/1.397436))/flatAt(g)*d;ra=mix(ra,k,kw);}
 if(s.x>.86&&s.x<1.&&s.y>.70&&s.y<1.10)ra=fader(s,ra);
 float low=1.-(1.-smoothstep(oy+1.03,oy+1.40,p.y))*(1.-smoothstep(fx,fx+.62,p.x));
 vec3 lt=texture2D(lit,vec2((s.x-LB.x)/(LB.y-LB.x),(s.y-LB.z)/(LB.w-LB.z))).rgb;// 빛 그림은 하나라서 낮 빛은 절반까지, 밤 빛은 절반부터
 float dW=(1.-night)*step(night,.5),nW=smoothstep(.5,1.,night);lt=mix(lt*lt*1.6,vec3(mix(.80,.20,nW)),low);float g=dot(lt,vec3(.3333));
 // 빛의 세기와 색: 낮과 밤
 vec3 wA=mix(vec3(.752,.730,.694),NA,night),wB=(vec3(.643,.615,.556)*dW+NM*nW)*lt/max(g,.01),wC=NC*night*mix(1.,g*1.15,pool*nW);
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
 vec3 wF=vec3(.643,.615,.556)*(1.-night);vec3 rw=ra.x*wA*.684+ra.y*wF*.42+ra.z*wC*lampAt(vec2(.5,.15));vec3 rf=wA*.684+wF*.42+wC*lampAt(vec2(.5,.15));
 col=mix(col,floorc*mix(vec3(1.),rw/rf,step(p.x,1.)*step(0.,p.x)),low);
 col=col/(1.+max(col-.86,0.)*.9);col=pow(clamp(col,0.,1.),vec3(1./2.2));col+=(h2(gl_FragCoord.xy*.37)-.5)*mix(.014,.012,night);gl_FragColor=vec4(col,1.);}`;

  /* 낮에 드는 빛. 자주 안 바뀌니까 작은 그림으로 한 번만 그려 두고 씀 (0 나뭇잎, 1 한 줄기, 2 유리) */
  const LS = `precision highp float;varying vec2 p;uniform float sun,mode,tm;
float leaf(vec2 q,float L,float w,float e){q.y=abs(q.y);float x=clamp(q.x/L,0.,1.);float h=w*pow(max(sin(3.1416*pow(x,.82)),.0001),.9)*(1.-.18*x);float d=max(q.y-h,max(-q.x,q.x-L));return smoothstep(e,-e,d);}
float branch(vec2 q,vec2 o,float a,float len,float k,float e,float sd){q-=o;float c=cos(a),s=sin(a);q=vec2(q.x*c+q.y*s,-q.x*s+q.y*c);q.y-=k*q.x*q.x;float v=smoothstep(.0035+e*.8,.0035-e*.8,abs(q.y))*smoothstep(-e,e,q.x)*smoothstep(len+e,len-e,q.x)*.8;
 for(int i=0;i<13;i++){float t=(float(i)+.6)/13.;float r=fract(sin((float(i)+sd)*91.7)*4371.3);float sg=mod(float(i),2.)<.5?1.:-1.;vec2 b=q-vec2(t*len,0.);float an=sg*(.62+.34*r-.30*t);float ca=cos(an),sa=sin(an);b=vec2(b.x*ca+b.y*sa,-b.x*sa+b.y*ca);v=max(v,leaf(b,(.135+.05*r)*(1.-.45*t*t),.021+.007*r,e*(.8+.7*r)));}
 vec2 b=q-vec2(len*.98,0.);return max(v,leaf(b,.10,.017,e));}
vec3 spec(float t){vec3 c=vec3(exp(-pow((t-.20)/.17,2.)),exp(-pow((t-.48)/.17,2.)),exp(-pow((t-.76)/.18,2.)));c.r+=.45*exp(-pow((t-.97)/.09,2.));return c;}
float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
vec2 hh(vec2 q){return vec2(h(q),h(q+37.7));}
float vn(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 q){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*vn(q);q=mat2(1.6,1.2,-1.2,1.6)*q+3.1;a*=.5;}return v;}
// 밤: 3 달빛, 4 촛불, 5 별빛, 6 비
vec3 moon(vec2 q){float d=length((q-vec2(.16,.20))*vec2(.95,.70));float c=fb(q*1.15+vec2(tm*.020,-tm*.007)+fb(q*1.6-tm*.012)*.8);float v=.07+1.40*exp(-d*d*2.3)+.16*exp(-d*1.6);v*=mix(.62,1.14,smoothstep(.28,.62,c));return vec3(v)*mix(vec3(1.04,1.01,.96),vec3(.80,.94,1.20),smoothstep(.05,.8,d));}
vec3 candle(vec2 q){vec2 o=vec2(1.02,.06)+vec2(sin(tm*2.3)*.006,sin(tm*3.1+1.)*.005);vec2 e=q-o;float a=atan(e.y,e.x);float d=length(e)*(1.+.025*sin(a*3.+tm*1.9)+.018*sin(a*7.-tm*2.7));return vec3(.05+1.75*exp(-d*d*1.55)+.42*exp(-d*2.4));}
vec3 stars(vec2 q){vec2 c=vec2(.446,.640),e=q-c;float r=length(e),a=atan(e.y,e.x),t=tm*.018;vec3 v=vec3(0.);
 float sw=a*2.+log(r+.05)*3.4+t*2.;float neb=fb(vec2(cos(sw),sin(sw))*1.25+vec2(r*3.1,-t*1.3));float arm=smoothstep(.34,.74,neb)*exp(-r*r*.9);v+=mix(vec3(.10,.17,.60),vec3(.50,.20,.60),smoothstep(.18,.85,r+neb*.3))*arm*.85+vec3(.05,.07,.20)*(.35+.65*neb);
 float cs=cos(t),sn=sin(t);vec2 k=vec2(e.x*cs-e.y*sn,e.x*sn+e.y*cs);
 for(int L=0;L<3;L++){float S=L==0?7.:L==1?13.:24.;vec2 g=k*S+float(L)*19.3,i=floor(g),f=fract(g);vec2 o=.2+.6*hh(i);float m=h(i+7.);if(m>(L==0?.52:L==1?.42:.45)){vec2 d=(f-o)/S;float R=L==0?.0058:L==1?.0034:.0021;R*=.7+.6*h(i+3.);float w=.78+.22*sin(tm*(.6+1.6*h(i+5.))+m*40.);float s=exp(-dot(d,d)/(R*R));if(L==0){vec2 b=abs(d);s+=.55*(exp(-b.x/.011-b.y*b.y/(.0009*.0009*2.2))+exp(-b.y/.011-b.x*b.x/(.0009*.0009*2.2)));}
  float hu=h(i+11.);vec3 co=hu<.45?vec3(1.,.93,.80):hu<.78?vec3(.78,.88,1.):vec3(1.,.76,.84);v+=co*s*w*(L==0?1.6:L==1?1.25:.8);}}
 return v;}
vec3 rain(vec2 q){vec2 u=vec2(q.x*.97+q.y*.16,q.y*.99-q.x*.12);float d=length((q-vec2(.16,.22))*vec2(.92,.68)),d2=length((q-vec2(.98,.78))*vec2(.9,.8));vec3 v=vec3(.24,.46,.76)*(.17+.70*exp(-d*d*1.8)+.26*exp(-d2*d2*2.2));
 float s=0.,b=0.;
 for(int L=0;L<2;L++){float S=L==0?11.:21.;vec2 g=u*vec2(S,S*.66)+float(L)*7.7,i=floor(g),f=fract(g);vec2 o=.2+.6*hh(i);vec2 e=(f-o)/vec2(S,S*.66);float R=(L==0?.0088:.0048)*(.5+.8*h(i+2.))*step(.42,h(i+6.));float D=length(e*vec2(1.,.84)+vec2(0.,.0012))/max(R,.0005);b+=exp(-D*D*1.9)*.62;s+=exp(-pow(D-1.35,2.)*5.)*.16;}
 for(int L=0;L<3;L++){float S=L==0?4.:L==1?7.:11.;float i=floor(u.x*S+float(L)*3.3),sp=(.09+.15*h(vec2(i,3.+float(L))))*(1.+.25*float(L));float x0=(i+.2+.6*h(vec2(i,9.)))/S-float(L)*3.3/S;float y=mod(tm*sp+h(vec2(i,1.))*2.8,2.8)-.6;float wob=.010*sin(u.y*13.+i*5.)+.0035*sin(u.y*47.+i);float X=u.x-x0-wob,Y=u.y-y,z=1.-.22*float(L);
  float D=length(vec2(X,Y*(Y>0.?1.:.50)))/(.0105*z);b+=exp(-D*D*2.)*1.05;s+=exp(-pow(D-1.4,2.)*4.)*.20;float tr=step(Y,0.)*smoothstep(-.95,-.04,Y);b+=exp(-X*X/(.0027*.0027*z))*tr*.55;s+=(exp(-pow((X-.0070)/.0030,2.))+exp(-pow((X+.0070)/.0030,2.)))*tr*.20;}
 return v*(1.-min(s,.7))*(1.+b*1.25)+vec3(.62,.80,1.)*b*.16;}
void main(){vec2 q=p;vec3 g;
 if(mode>2.5){g=mode<3.5?moon(q):mode<4.5?candle(q):mode<5.5?stars(q):rain(q);}
 else if(mode<.5){q-=vec2(sun*.05,sun*.03);float v=0.;
  v=max(v,branch(q,vec2(1.12,-.16),2.62,.98,.20,.010,1.)*.92);
  v=max(v,branch(q,vec2(.52,-.24),1.98,.80,-.26,.016,17.)*.78);
  v=max(v,branch(q,vec2(1.30,.34),2.86,.78,.30,.022,31.)*.62);
  v=max(v,branch(q,vec2(-.34,-.10),.70,.62,.24,.020,47.)*.60);
  float far=smoothstep(1.55,.15,q.y+q.x*.16);g=vec3(mix(.46,1.,far))*(1.-.80*v);}
 else if(mode<1.5){float a=.80;vec2 r=vec2(q.x*cos(a)+q.y*sin(a),-q.x*sin(a)+q.y*cos(a));r.y-=-.02+sun*.10;float w=.84+r.x*.16,e=.014+.030*smoothstep(-.2,1.4,r.x);
  float b=smoothstep(-.185*w-e,-.185*w+e,r.y)*smoothstep(.150*w+e,.150*w-e,r.y);float n=smoothstep(.205*w-e,.205*w+e,r.y)*smoothstep(.238*w+e,.238*w-e,r.y);
  g=vec3(.10+.92*max(b,n*.8)*mix(1.,.72,smoothstep(.2,1.5,r.x)));}
 else{float a=.62;vec2 o=vec2(-.10,.02);vec2 r=q-o;r=vec2(r.x*cos(a)+r.y*sin(a),-r.x*sin(a)+r.y*cos(a));r.y-=.03+sun*.06;float w=.055+.150*max(r.x,0.),t=r.y/w*.5+.5;float bend=r.x*r.x*.05;t+=bend;
  float in1=smoothstep(-.12,.10,t)*smoothstep(1.14,.92,t)*smoothstep(-.1,.25,r.x);vec3 c=spec(clamp(t,0.,1.));
  vec2 r2=r;r2.y-=-.30-.06*r.x;float t2=r2.y/(.012+.045*max(r2.x,0.))*.5+.5;float in2=smoothstep(-.1,.12,t2)*smoothstep(1.12,.9,t2)*smoothstep(.1,.5,r2.x)*.55;
  float base=mix(.58,.40,smoothstep(0.,1.5,q.y));g=vec3(base)+c*in1*.95*mix(1.,.62,smoothstep(.3,1.5,r.x))+spec(clamp(t2,0.,1.))*in2*.7;}
 gl_FragColor=vec4(sqrt(clamp(g/1.6,0.,1.)),1.);}`;

  let cv, gl, pr, lp, LU = {}, fb, U = {}, tex = {}, imgs, ok = false, raf = 0, last = 0, full = true, W = 1, H = 1, X0 = 0, X1 = 1, FX = 99, mode = 0, litFor = '';
  let covers = [null, null], front = 0, bandPx = new Uint8Array(512 * 4);
  /* 밤 분위기: 은은한 빛(NA), 램프 자리 빛(NC), 왼쪽 위에서 드는 빛(NM), 촛불처럼 램프 빛을 모을지(pool), 움직임 */
  const NIGHTS = [
    { m: 0, A: [.040, .041, .046], C: [.50, .385, .275], M: [0, 0, 0], pool: 0 },
    { m: 3, A: [.016, .020, .032], C: [.040, .029, .020], M: [.205, .262, .385], pool: 0, fps: 8 },
    { m: 4, A: [.022, .017, .014], C: [.86, .455, .185], M: [0, 0, 0], pool: 1, fps: 20 },
    { m: 5, A: [.017, .018, .036], C: [.050, .036, .030], M: [.40, .42, .56], pool: 0, fps: 12 },
    { m: 6, A: [.014, .019, .029], C: [.060, .042, .028], M: [.300, .300, .320], pool: 0, fps: 24 },
  ];
  let nm = 0, N0 = NIGHTS[0], clock = 0, drew = 0;
  const mixN = { A: [...N0.A], C: [...N0.C], M: [...N0.M], pool: 0 };
  const s = { oy: .06, ky: 1.6, night: 0, rot: 0, spin: 0, th: REST, lift: 0, rec: 0, look: 0, mixc: 0, lamp: 0, sun: 0, pit: 0, press: [0, 0, 0] };
  const to = { night: 0, spin: 0, th: REST, lift: 0, rec: 0, look: 0, lamp: 0, sun: 0, pit: 0, press: [0, 0, 0] };
  let speed = 1;
  let FLOOR = [[225, 222, 215], [28, 25, 22]].map(c => c.map(v => Math.pow(v / 255, 2.2)));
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
    const make = fs => {
      const pg = gl.createProgram();
      for (const [t, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(pg, o); }
      gl.bindAttribLocation(pg, 0, 'a'); gl.linkProgram(pg); return pg;
    };
    const at = (pg, ns) => Object.fromEntries(ns.map(n => [n, gl.getUniformLocation(pg, n)]));
    lp = make(LS); LU = at(lp, ['S', 'sun', 'mode', 'tm']); pr = make(FS); U = at(pr, ['S', 'LB', 'fx', 'lit', 'oy', 'ky', 'night', 'rot', 'th', 'lift', 'rec', 'look', 'mixc', 'lamp', 'press', 'floorc', 'NA', 'NC', 'NM', 'pool', 'pit', 'da', 'db', 'dc', 'arm', 'shape', 'c0', 'c1', 'band']);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    tex = {}; for (const k in imgs) tex[k] = texture(imgs[k]);
    tex.c0 = texture(covers[0] || blank()); tex.c1 = texture(covers[1] || blank()); tex.band = texture(bandPx); tex.lit = texture(blank()); fb = gl.createFramebuffer(); litFor = ''; ok = true; full = true;
  }
  const LY = [-.12, 1.5];
  function light() {
    const lm = s.night > .5 && N0.m ? N0.m : mode, fine = lm === 5 || lm === 6 ? (X1 - X0 > 1.3 ? 1.3 : 2) : 1, w = Math.min(1100 * fine, Math.round(460 * fine * (X1 - X0))), h = Math.round(740 * fine), key = [lm, lm > 2 ? clock.toFixed(2) : Math.round(s.sun * 160), w, X0.toFixed(3)].join(); if (key === litFor) return; litFor = key;
    gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, tex.lit); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex.lit, 0);
    gl.useProgram(lp); gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, w, h); gl.uniform4f(LU.S, X0, X1, LY[1], LY[0]); gl.uniform1f(LU.sun, s.sun); gl.uniform1f(LU.mode, lm); gl.uniform1f(LU.tm, clock);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  const flicker = t => .93 + .055 * Math.sin(t * 5.1) * Math.sin(t * 1.7 + 1) + .035 * Math.sin(t * 11.3 + 2) * Math.sin(t * 2.9) - .10 * Math.pow(Math.max(0, Math.sin(t * .83 + .6)), 24);
  function draw() {
    if (!ok || gl.isContextLost()) return;
    light(); gl.useProgram(pr); gl.viewport(0, 0, cv.width, cv.height);
    if (full) gl.disable(gl.SCISSOR_TEST);
    else { const u = cv.width / (X1 - X0), top = Math.floor((s.oy + .19) * u), h = Math.ceil(.90 * u); gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor(-X0 * u), cv.height - top - h, Math.ceil(u), h); } // 돌아가는 판 자리만 다시 그림
    ['da', 'db', 'dc', 'arm', 'shape', 'c0', 'c1', 'band', 'lit'].forEach((k, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[k]); gl.uniform1i(U[k], i); });
    gl.uniform4f(U.S, X0, X1, 0, H / W); gl.uniform4f(U.LB, X0, X1, LY[0], LY[1]); gl.uniform1f(U.fx, FX);
    for (const k of ['oy', 'ky', 'night', 'rot', 'th', 'lift', 'rec', 'look', 'mixc', 'lamp', 'pit']) gl.uniform1f(U[k], s[k]);
    gl.uniform3fv(U.press, s.press); const fl = N0.m === 4 ? flicker(clock) : 1; gl.uniform3fv(U.NA, mixN.A); gl.uniform3fv(U.NC, mixN.C.map(v => v * fl)); gl.uniform3fv(U.NM, mixN.M); gl.uniform1f(U.pool, mixN.pool); gl.uniform3fv(U.floorc, FLOOR[0].map((v, i) => v + (FLOOR[1][i] - v) * s.night));
    gl.drawArrays(gl.TRIANGLES, 0, 3); full = false;
  }
  function tick(t) {
    raf = 0; const dt = Math.min(.05, (t - last) / 1000); if (dt < .012) { raf = requestAnimationFrame(tick); return; }
    last = t; let mv = false;
    const go = (a, b, k, e = .0008) => { const d = b - a; if (Math.abs(d) < e) return b; mv = true; full = true; return a + d * (1 - Math.exp(-dt * k)); };
    for (const [k, v] of [['night', 4], ['rec', 3.6], ['look', 5], ['lamp', 7], ['sun', .6], ['pit', 38]]) s[k] = go(s[k], to[k], v);
    for (const k of ['A', 'C', 'M']) mixN[k] = mixN[k].map((v, i) => go(v, N0[k][i], 3.2, .0004)); mixN.pool = go(mixN.pool, N0.pool, 3.2, .002);
    if (s.night > .5 && N0.fps && s.spin && !still.matches) { clock += dt; if (t - drew > 1000 / N0.fps) { drew = t; full = true; } } // 노래가 나올 때만 천천히 움직임
    s.mixc = go(s.mixc, front, 4.5); s.press = s.press.map((v, i) => go(v, to.press[i], to.press[i] ? 30 : 9, .01));
    if (Math.abs(s.spin - to.spin) > .01) mv = true; s.spin += (to.spin - s.spin) * (1 - Math.exp(-dt * (to.spin ? 2.2 : 1.7))); if (Math.abs(s.spin) < .012 && !to.spin) s.spin = 0;
    if (!still.matches) s.rot = (s.rot + s.spin * dt * 3.4907 * speed) % (Math.PI * 2); // 33과 1/3 회전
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
    size(oy, ky, unit, left, fade) {
      if (!cv) return;
      if (oy !== undefined) {
        const all = cv.clientWidth || 1; W = unit || all; H = cv.clientHeight || 1; s.oy = oy / W; s.ky = ky / W; X0 = -(left || 0) / W; X1 = X0 + all / W; FX = fade || 99;
        const r = Math.min(2.5, devicePixelRatio || 1, 1200 / W, 2400 / all), w = Math.round(all * r), h = Math.round(w * H / all); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      }
      kick();
    },
    /* 테마 바닥색(낮, 밤)과 낮에 드는 빛 */
    dress({ floors, rays, nights }) { if (nights !== undefined && nights !== nm) { nm = nights; N0 = NIGHTS[nm] || NIGHTS[0]; mixN.M = [0, 0, 0]; litFor = ''; } if (floors) FLOOR = floors.map(c => c.map(v => Math.pow(v / 255, 2.2))); if (rays !== undefined) { mode = rays; litFor = ''; } kick(); },
    /* 빛 고르는 화면의 작은 견본: 진짜 빛을 작게 그려서 돌려줌 */
    sample(m, dark) {
      const nt = dark ? NIGHTS[m] : null; if (nt) m = nt.m || 4; const N = 200, c = document.createElement('canvas'); c.width = c.height = N; if (!ok) return c;
      const t = texture(blank()), px = new Uint8Array(N * N * 4); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.useProgram(lp); gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, N, N);
      const [x, y, w] = nt ? [.0, -.06, 1.0] : m === 0 ? [.02, -.10, .62] : m === 1 ? [-.02, .02, .86] : [.02, .02, .84]; gl.uniform4f(LU.S, x, x + w, y + w, y); gl.uniform1f(LU.sun, 0); gl.uniform1f(LU.mode, m); gl.uniform1f(LU.tm, 6); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteTexture(t); litFor = ''; kick();
      const X = c.getContext('2d'), D = X.createImageData(N, N), K = [.80, .775, .715]; for (let i = 0; i < px.length; i += 4) {
        if (nt) { // 밤 견본: 램프는 오른쪽 위에서 퍼지는 빛으로
          const X1 = (i / 4 % N) / N, Y1 = (i / 4 / N | 0) / N, z = 1.6 * Math.exp(-((1.05 - X1) ** 2 + (Y1 + .1) ** 2) * 1.5) * .62 + .10; let gv = 0; for (let j = 0; j < 3; j++) gv += (px[i + j] / 255) ** 2 * 1.6 / 3;
          for (let j = 0; j < 3; j++) { const l = nt.A[j] * .9 + nt.M[j] * (px[i + j] / 255) ** 2 * 1.6 * .8 + nt.C[j] * z * (nt.pool ? gv * .95 : 1); D.data[i + j] = 255 * Math.pow(Math.min(1, l), 1 / 2.2); } D.data[i + 3] = 255; continue;
        }
        for (let j = 0; j < 3; j++) { const v = px[i + j] / 255, l = K[j] * (.42 + .72 * v * v * 1.6); D.data[i + j] = 255 * Math.pow(Math.min(1, l / (1 + Math.max(0, l - .86) * .9)), 1 / 2.2); } D.data[i + 3] = 255; }
      X.putImageData(D, 0, 0); return c;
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
    /* 피치 막대: 자리(-1 느리게 .. 1 빠르게)와 그때 도는 빠르기 */
    pitch(at, rate) { to.pit = at; speed = rate; kick(); },
    now(k) { s[k] = to[k]; },
    press(i, on) { to.press[i] = on ? 1 : 0; kick(); },
  };
})();

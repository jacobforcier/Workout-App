/* Shared 3D training figure. Each exercise in moves.js supplies only a pose, equipment and cues. */
const T=window.THREE;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),lerp=(a,b,t)=>a+(b-a)*t,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),ss=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)};
function createStudio(R){
const scene=new T.Scene(),POD=[];
{const s=new T.Scene();s.background=new T.Color(0x2b3035);const box=(x,y,z,w,h,c,i)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(i),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)};
box(0,5,0,6,6,0xffffff,5);box(-5,2,3,3,5,0xfff0e0,6);box(5,1.5,-3,2,5,0xdfeaff,7);box(-4,1,-4,1.2,5,0xffffff,8);box(0,-4,0,9,9,0x6b6660,1);
const g=new T.PMREMGenerator(R);scene.environment=g.fromScene(s,.03).texture}
const key=new T.DirectionalLight(0xfff1e0,2.5);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-1.25,right:1.25,top:1.45,bottom:-1.1,near:.5,far:9});key.shadow.radius=3.2;key.shadow.bias=-.0004;key.shadow.normalBias=.012;scene.add(key,key.target);
const rim=new T.DirectionalLight(0xcfe0ff,1.5);scene.add(rim,rim.target);
const std=(color,roughness,o={})=>new T.MeshStandardMaterial({color,roughness,...o});
const mesh=(g,m,p)=>{const o=new T.Mesh(g,m);o.castShadow=o.receiveShadow=true;p.add(o);return o};
{const p=[[0,0],[1.03,0],[1.05,-.006],[1.058,-.02],[1.058,-.075],[1.03,-.09]].map(([x,y])=>new T.Vector2(x,y)).reverse();
const d=mesh(new T.LatheGeometry(p,96),std(0x39424a,.78,{envMapIntensity:.5}),scene);POD.push(d);d.castShadow=false;
const r=mesh(new T.TorusGeometry(1.0,.0035,8,120),std(0xe8622c,.5),scene);r.rotation.x=Math.PI/2;r.position.set(0,.0005,0);POD.push(r);r.castShadow=false}
/* ---------- Skeleton: x forward, y up, z to the figure's right ---------- */
const L={th:.44,sh:.43,ua:.29,fa:.25};
const BONES=['body','thR','thL','shR','shL','uaR','uaL','faR','faL','scR','scL','hd','pel','mid'],bone=Object.fromEntries(BONES.map(n=>[n,new T.Matrix4()]));
function mid(a,b,l1,l2,pole){const d=b.clone().sub(a),D=Math.min(d.length(),l1+l2-.0005);d.normalize();const x=(l1*l1-l2*l2+D*D)/(2*D),h=Math.sqrt(Math.max(0,l1*l1-x*x)),p=pole.clone().addScaledVector(d,-pole.dot(d)).normalize();return{j:a.clone().addScaledVector(d,x).addScaledVector(p,h),p}}
function frame(m,o,dir,front){const y=dir.clone().normalize(),x=front.clone().addScaledVector(y,-front.dot(y)).normalize();return m.makeBasis(x,y,x.clone().cross(y)).setPosition(o)}
const HEAD=new T.Group(),SHOE={},PROPS={},J={};
/* Muscles as tapered capsules, blended into one skin. [bone,x,y,z,r, bone,x,y,z,r, group]. Limb y runs down the limb, x is its front. */
const P=[];let side='';const add=(b,x,y,z,r,c,X,Y,Z,Q,grp='')=>P.push({b:BONES.indexOf(b),a:V(x,y,z),r,c:BONES.indexOf(c),d:V(X,Y,Z),q:Q,grp,side});
const B='body';
add('pel',-.006,.01,-.058,.076,'pel',-.006,.01,.058,.076);add('pel',0,.09,-.053,.078,'pel',0,.09,.053,.078);add('mid',0,.17,-.056,.079,'mid',0,.17,.056,.079);add(B,0,.255,-.066,.084,B,0,.255,.066,.084);add(B,-.006,.345,-.074,.08,B,-.006,.345,.074,.08);
add(B,-.022,.43,0,.064,'hd',.02,.12,0,.048);
for(const s of[1,-1]){side=s>0?'R':'L';const th='th'+side,sh='sh'+side,ua='ua'+side,fa='fa'+side,sc='sc'+side,m=s;
 add(B,.034,.35,.05*s,.048,sc,.022,-.03,-.047*s,.042,'pecs');add(B,-.026,.2,.076*s,.044,sc,-.018,-.055,-.06*s,.05,'lats');add(B,-.026,.505,.022*s,.032,sc,-.004,.023,-.032*s,.034,'traps');add(B,-.044,.25,.04*s,.046,sc,-.038,-.035,-.124*s,.05,'back');
 add('pel',.03,.07,.03*s,.05,B,.034,.25,.034*s,.052,'abs');
 add(sc,.002,.003,-.016*s,.05,ua,0,.1,-.006*m,.036,'delts');
 add('pel',-.046,.025,.054*s,.062,th,-.03,.09,0,.064,'glutes');add('pel',-.012,.055,.098*s,.034,th,-.008,.1,-.03*m,.048,'glutes');add('pel',.022,.03,.074*s,.054,th,.016,.14,0,.056,'hipflex');
 add(th,0,0,0,.062,th,0,.43,0,.043);
 add(th,.024,.1,-.004*m,.054,th,.014,.35,0,.036,'quads');add(th,.006,.12,-.026*m,.046,th,.008,.34,-.016*m,.032,'quads');add(th,.01,.24,.02*m,.036,th,.012,.37,.014*m,.03,'quads');
 add(th,-.022,.1,0,.052,th,-.012,.36,0,.034,'hams');add(th,0,.03,.026*m,.052,th,0,.24,.014*m,.036);
 add(th,.016,.42,0,.029,sh,.014,.05,0,.026);
 add(sh,0,0,0,.041,sh,0,.43,0,.0285);add(sh,-.02,.08,.01*m,.04,sh,-.012,.24,.006*m,.026,'calves');add(sh,-.02,.07,-.012*m,.038,sh,-.012,.22,-.008*m,.026,'calves');add(sh,.006,.08,-.004*m,.03,sh,.002,.3,0,.022);
 add(ua,0,.02,0,.038,ua,0,.29,0,.029);add(ua,.014,.1,0,.03,ua,.01,.21,0,.026,'biceps');add(ua,-.016,.08,0,.033,ua,-.01,.22,0,.026,'triceps');
 add(fa,0,0,0,.029,fa,0,.25,0,.0208,'forearms');add(fa,0,.03,.004,.031,fa,0,.15,.002,.022,'forearms');
}
for(const p of P){const g=(b,r)=>b===0||b>8?r+.0075:b<3?r*1.13+.003:b<5?r*1.14+.0022:r*1.2+.0025;p.r=g(p.b,p.r);p.q=g(p.c,p.q)}
const N=P.length,K=.017,trim=.0125;for(const p of P){p.r-=trim*.8;p.q-=trim*.7}
const uA=P.map(()=>new T.Vector4()),uB=P.map(()=>new T.Vector4()),tmp=V();
function setMuscles(){P.forEach((p,i)=>{tmp.copy(p.a).applyMatrix4(bone[BONES[p.b]]);uA[i].set(tmp.x,tmp.y,tmp.z,p.r);tmp.copy(p.d).applyMatrix4(bone[BONES[p.c]]);uB[i].set(tmp.x,tmp.y,tmp.z,p.q)})}
function field(A,B2,k){const n=A.length,f=new Float64Array(n*9);for(let i=0;i<n;i++){const a=A[i],b=B2[i],x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;f.set([a.x,a.y,a.z,x,y,z,1/Math.max(x*x+y*y+z*z,1e-9),a.w,b.w-a.w],i*9)}
  const fn=(x,y,z,share)=>{let S=0;for(let i=0,j=0;i<n;i++,j+=9){const px=x-f[j],py=y-f[j+1],pz=z-f[j+2];let h=(px*f[j+3]+py*f[j+4]+pz*f[j+5])*f[j+6];h=h<0?0:h>1?1:h;const u=px-h*f[j+3],v=py-h*f[j+4],w=pz-h*f[j+5],d=Math.sqrt(u*u+v*v+w*w)-f[j+7]-h*f[j+8];if(share)share[i]=[d,h];if(d<.35)S+=Math.exp(-d/k)}return S?-k*Math.log(S):.35};return fn}
// Surface nets: turns a distance field into an even mesh
function nets(f,lo,hi,c){const n=[0,1,2].map(i=>Math.ceil((hi[i]-lo[i])/c)+1),[X,Y,Z]=n,D=new Float32Array(X*Y*Z).fill(1),id=(i,j,k)=>i+X*(j+Y*k),q=4;
  for(let k=0;k<Z;k+=q)for(let j=0;j<Y;j+=q)for(let i=0;i<X;i+=q){const e=f(lo[0]+(i+1.5)*c,lo[1]+(j+1.5)*c,lo[2]+(k+1.5)*c);const far=Math.abs(e)>c*3.4;for(let z=k;z<Math.min(Z,k+q);z++)for(let y=j;y<Math.min(Y,j+q);y++)for(let x=i;x<Math.min(X,i+q);x++)D[id(x,y,z)]=far?e:f(lo[0]+x*c,lo[1]+y*c,lo[2]+z*c)}
  const vi=new Int32Array(X*Y*Z).fill(-1),pos=[],idx=[];
  for(let k=0;k<Z-1;k++)for(let j=0;j<Y-1;j++)for(let i=0;i<X-1;i++){let m=0,sx=0,sy=0,sz=0,cnt=0;const v=[];for(let g=0;g<8;g++){v[g]=D[id(i+(g&1),j+(g>>1&1),k+(g>>2))];if(v[g]<0)m|=1<<g}if(!m||m===255)continue;
    for(let a=0;a<8;a++)for(const b of[1,2,4])if(!(a&b)&&(v[a]<0)!==(v[a|b]<0)){const t=v[a]/(v[a]-v[a|b]);sx+=(a&1)+(b===1?t:0);sy+=(a>>1&1)+(b===2?t:0);sz+=(a>>2)+(b===4?t:0);cnt++}
    vi[id(i,j,k)]=pos.length/3;pos.push(lo[0]+(i+sx/cnt)*c,lo[1]+(j+sy/cnt)*c,lo[2]+(k+sz/cnt)*c)}
  const quad=(a,b,c2,d,fl)=>{if(a<0||b<0||c2<0||d<0)return;fl?idx.push(a,b,c2,a,c2,d):idx.push(a,c2,b,a,d,c2)};
  for(let k=1;k<Z-1;k++)for(let j=1;j<Y-1;j++)for(let i=1;i<X-1;i++){const s=D[id(i,j,k)]<0;
    if(s!==(D[id(i+1,j,k)]<0))quad(vi[id(i,j-1,k-1)],vi[id(i,j,k-1)],vi[id(i,j,k)],vi[id(i,j-1,k)],s);
    if(s!==(D[id(i,j+1,k)]<0))quad(vi[id(i-1,j,k-1)],vi[id(i-1,j,k)],vi[id(i,j,k)],vi[id(i,j,k-1)],s);
    if(s!==(D[id(i,j,k+1)]<0))quad(vi[id(i-1,j-1,k)],vi[id(i,j-1,k)],vi[id(i,j,k)],vi[id(i-1,j,k)],s)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);return g}
// Small parts that don't bend (head, hands) use the same method, with exact normals
function solid(caps,k,c,m,parent){const A=caps.map(p=>new T.Vector4(p[0],p[1],p[2],p[3])),B2=caps.map(p=>new T.Vector4(p[4]??p[0],p[5]??p[1],p[6]??p[2],p[7]??p[3])),f=field(A,B2,k),lo=[9,9,9],hi=[-9,-9,-9];
  for(const v of[...A,...B2])[v.x,v.y,v.z].forEach((x,i)=>{lo[i]=Math.min(lo[i],x-v.w-.03);hi[i]=Math.max(hi[i],x+v.w+.03)});
  const g=nets(f,lo,hi,c),q=g.attributes.position,nn=[],h=.002;for(let i=0;i<q.count;i++){let x=q.getX(i),y=q.getY(i),z=q.getZ(i),u;for(let t=0;t<3;t++){const d=f(x,y,z);u=V(f(x+h,y,z)-d,f(x,y+h,z)-d,f(x,y,z+h)-d).normalize();x-=u.x*d;y-=u.y*d;z-=u.z*d}q.setXYZ(i,x,y,z);nn.push(u.x,u.y,u.z)}
  g.setAttribute('normal',new T.Float32BufferAttribute(nn,3));return mesh(g,m,parent)}

const SKIN=0xcfc6b8,skinM=std(SKIN,.5);
const U={pA:{value:uA},pB:{value:uB},D:{value:BONES.map(()=>new T.Matrix4())},glow:{value:1}};
const GL=`uniform vec4 pA[${N}],pB[${N}];uniform mat4 D[${BONES.length}];attribute vec4 bi,bw;attribute float hot;attribute vec3 cloth;varying float vHot,vAO;varying vec3 vCloth;vec3 dP,dN;
vec4 fld(vec3 p){float S=0.;vec3 G=vec3(0.);for(int i=0;i<${N};i++){vec3 a=p-pA[i].xyz,b=pB[i].xyz-pA[i].xyz;float h=clamp(dot(a,b)/max(dot(b,b),1e-8),0.,1.);vec3 q=a-h*b;float l=length(q),d=l-mix(pA[i].w,pB[i].w,h),e=exp(-d/${K});S+=e;G+=e*q/max(l,1e-4);}S=max(S,1e-30);return vec4(G/S,-${K}*log(S));}
void dfm(){vec4 p=vec4(position,1.);vec3 q=(D[int(bi.x)]*p*bw.x+D[int(bi.y)]*p*bw.y+D[int(bi.z)]*p*bw.z+D[int(bi.w)]*p*bw.w).xyz;vec4 f;for(int i=0;i<STEPS;i++){f=fld(q);q-=f.xyz*clamp(f.w/max(dot(f.xyz,f.xyz),.35),-.03,.03)*.95;}

#ifdef LITE
dN=normalize(f.xyz+1e-6);vAO=1.;
#else
f=fld(q);dN=normalize(f.xyz+1e-6);float s=fld(q+dN*.045).w/.045;vAO=clamp(s*.75+.3,.25,1.);
#endif
dP=q+dN*max(max(.0095*smoothstep(-.004,.014,cloth.x),.0075*smoothstep(-.002,.005,cloth.y)),.004*smoothstep(-.002,.004,cloth.z));vHot=hot;vCloth=cloth;}
`;
const patch=(m,depth)=>{m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.vertexShader=(depth?"#define LITE\n#define STEPS 2\n":"#define STEPS 3\n")+GL+(depth?s.vertexShader.replace('#include <begin_vertex>','dfm();vec3 transformed=dP;'):s.vertexShader.replace('#include <beginnormal_vertex>','dfm();vec3 objectNormal=dN;').replace('#include <begin_vertex>','vec3 transformed=dP;'));
  if(!depth)s.fragmentShader='varying float vHot,vAO;varying vec3 vCloth;uniform float glow;\n'+s.fragmentShader.replace('#include <color_fragment>',`vec3 cw=fwidth(vCloth),cm=smoothstep(-cw,cw,vCloth),band=1.-smoothstep(vec3(.009),vec3(.0105),vCloth);float cl=max(max(cm.x,cm.y),cm.z);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.037,.044)*(1.+.9*band.z),cm.z);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.028,.034)*(1.+1.1*band.y),cm.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.105,.135,.16)*(1.-.28*band.x),cm.x);
float hm=smoothstep(.38,.72,vHot);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.8,.16,.04),vec3(.68,.12,.03),max(cm.x,cm.y)),hm*glow);`)
  .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.85,cl);').replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=vAO;reflectedLight.indirectSpecular*=vAO*vAO;reflectedLight.directDiffuse*=mix(.72,1.,vAO);')};return m};
const skinMat=patch(std(SKIN,.5)),depthMat=patch(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}),true);
{const skull=HEAD;// Head: one clean shape with no facial features. Short hair and ears show which way it faces.
const g=new T.SphereGeometry(1,144,108),q=g.attributes.position,hl=new Float32Array(q.count);
for(let i=0;i<q.count;i++){const x=q.getX(i),y=q.getY(i),z=q.getZ(i),low=ss(.15,-1,y);
  let X=x*(x>0?.092:.1)*(1-low*(x>0?.12:.42))+low*.012,Y=y*(y>0?.112:.124),Z=z*.079*(1-low*.12);
  // hairline: high on the forehead, down past the temple, low at the nape
  const line=lerp(-.42,.56,ss(-.25,.55,x))-.1*ss(.35,.8,Math.abs(z))*ss(.1,.5,x),vol=ss(line-.02,line+.22,y);
  const n=1+vol*.06;X*=n;Y*=n;Z*=n;q.setXYZ(i,X+.006,Y+.168,Z);hl[i]=y-line}
g.setAttribute('hl',new T.BufferAttribute(hl,1));g.computeVertexNormals();
const hm=std(SKIN,.5);hm.onBeforeCompile=o=>{o.vertexShader='attribute float hl;varying float vH;\n'+o.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvH=hl;');o.fragmentShader='varying float vH;\n'+o.fragmentShader.replace('#include <color_fragment>','float hr=smoothstep(-fwidth(vH),fwidth(vH),vH);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.024,.019,.016),hr);').replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.72,hr);')};
mesh(g,hm,skull);
for(const s of[1,-1]){const e=mesh(new T.SphereGeometry(1,28,20),skinM,skull);e.scale.set(.0145,.026,.008);e.position.set(-.004,.156,s*.0775);e.rotation.set(s*-.08,s*.35,.18)}}
const soleM=std(0xf1ede4,.6),upM=std(0x2f3840,.72),tabM=std(0xe8622c,.55);
for(const k of['R','L']){const g=SHOE[k]=new T.Group(),o=k==='R'?1:-1,sh=new T.Shape();sh.moveTo(-.078,0);sh.bezierCurveTo(-.08,.034*o,-.05,.036*o,-.01,.034*o);sh.bezierCurveTo(.04,.033*o,.08,.05*o,.13,.049*o);sh.bezierCurveTo(.18,.047*o,.206,.028*o,.207,.002);sh.bezierCurveTo(.208,-.03*o,.17,-.042*o,.12,-.041*o);sh.bezierCurveTo(.06,-.038*o,.03,-.026*o,-.01,-.032*o);sh.bezierCurveTo(-.05,-.037*o,-.077,-.034*o,-.078,0);
const e=new T.ExtrudeGeometry(sh,{depth:.017,bevelEnabled:true,bevelSize:.004,bevelThickness:.004,bevelSegments:4,curveSegments:20});e.applyMatrix4(new T.Matrix4().makeBasis(V(0,1,0),V(0,0,1),V(1,0,0)));mesh(e,soleM,g).position.x=-.086;
const caps=[[-.047,-.039,0,.0285,-.052,.05,0,.03],[-.052,.04,-.006*o,.029,-.058,.13,-.011*o,.0265],[-.052,.04,.009*o,.029,-.058,.125,.019*o,.0265],[-.057,.12,-.006*o,.0245,-.062,.176,-.003*o,.02],[-.057,.12,.014*o,.0245,-.062,.166,.012*o,.0205],[.002,-.012,0,.034,-.036,.085,0,.025]];
const up=solid(caps,.0115,.005,upM,g),q=up.geometry.attributes.position,nq=up.geometry.attributes.normal;for(let i=0;i<q.count;i++)if(q.getX(i)<-.072)q.setX(i,-.072);
for(let i=0;i<4;i++){const y=.05+i*.018;let x=-.09;for(let j=0;j<q.count;j++)if(Math.abs(q.getZ(j))<.01&&Math.abs(q.getY(j)-y)<.006)x=Math.max(x,q.getX(j));x-=.0015;solid([[x-.007,y,-.02,.0032,x+.0035,y+.002,0,.0034],[x+.0035,y+.002,0,.0034,x-.007,y,.02,.0032]],.001,.0022,soleM,g)}
solid([[-.028,-.0745,0,.0055,-.055,-.0755,0,.0055]],.001,.003,tabM,g)}

function makeBell(k0=1){const bell=new T.Group();const iron=std(0x24292e,.42,{metalness:.25}),pr=[];for(let i=0;i<=44;i++){const a=-Math.PI/2+i/44*Math.PI,y=Math.sin(a)*.098,x=Math.cos(a)*.099;pr.push(new T.Vector2(Math.max(0,x),Math.max(y,-.084)))}
mesh(new T.LatheGeometry(pr,64),iron,bell);
const c=new T.CatmullRomCurve3([[-.045,.06],[-.066,.1],[-.068,.142],[-.05,.168],[-.02,.175],[.02,.175],[.05,.168],[.068,.142],[.066,.1],[.045,.06]].map(([z,y])=>V(0,y,z)));mesh(new T.TubeGeometry(c,90,.0162,20),iron,bell);
for(const s of[1,-1]){const b=mesh(new T.TorusGeometry(.0162,.0026,10,28),tabM,bell);b.position.copy(V(0,.09,s*.0612));b.rotation.x=Math.PI/2-s*.46}
bell.scale.setScalar(k0);return bell}
PROPS.bench=()=>{const fig=new T.Group();const pad=std(0x3b454e,.62),steel=std(0x20262b,.38,{metalness:.5}),rr=(w,h,r)=>{const s=new T.Shape();s.moveTo(r,0);s.lineTo(w-r,0);s.quadraticCurveTo(w,0,w,r);s.lineTo(w,h-r);s.quadraticCurveTo(w,h,w-r,h);s.lineTo(r,h);s.quadraticCurveTo(0,h,0,h-r);s.lineTo(0,r);s.quadraticCurveTo(0,0,r,0);return s};
const g=new T.ExtrudeGeometry(rr(.36,.074,.03),{depth:.8,bevelEnabled:true,bevelSize:.012,bevelThickness:.016,bevelSegments:6,curveSegments:12});mesh(g,pad,fig).position.set(-1.095,.362,-.4);
{const y=.3975,p=[V(-1.1065,y,-.4155),V(-.7235,y,-.4155),V(-.7235,y,.4155),V(-1.1065,y,.4155)];p.forEach((a,i)=>{const b=p[(i+1)%4];mesh(new T.TubeGeometry(new T.LineCurve3(a,b),1,.003,10),tabM,fig);const c=mesh(new T.SphereGeometry(.003,10,8),tabM,fig);c.position.copy(a)})}
mesh(new T.BoxGeometry(.3,.012,.7),steel,fig).position.set(-.915,.346,0);
for(const z of[-.29,.29]){const c=new T.CurvePath(),pt=[[-1.06,.012],[-1.035,.3],[-1.0,.335],[-.83,.335],[-.795,.3],[-.77,.012]].map(([x,y])=>V(x,y,z));for(let i=0;i<5;i++)c.add(new T.LineCurve3(pt[i],pt[i+1]));mesh(new T.TubeGeometry(c,80,.0155,14),steel,fig);for(const x of[-1.06,-.77]){const t=mesh(new T.CylinderGeometry(.021,.023,.024,20),std(0x14181c,.9),fig);t.position.set(x,.012,z)}}
const cb=mesh(new T.CylinderGeometry(.011,.011,.58,14),steel,fig);cb.rotation.x=Math.PI/2;cb.position.set(-.783,.14,0);return{g:fig}};
const steel=std(0x20262b,.38,{metalness:.5}),rubber=std(0x14181c,.9),wood=std(0xb98a5a,.55),strapM=std(0x4a545d,.8),padM=std(0x3b454e,.62),towelM=std(0xe9e4da,.95);
const cyl=(a,b,r,m,g,seg=18)=>{const d=b.clone().sub(a),o=mesh(new T.CylinderGeometry(r,r,1,seg),m,g);o.scale.y=d.length();o.position.copy(a).addScaledVector(d,.5);o.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());return o};
const rbox=(w,h,d,r,m,g)=>{const s=new T.Shape(),a=w/2-r,b=d/2-r;s.moveTo(-a,-b-r);s.lineTo(a,-b-r);s.quadraticCurveTo(a+r,-b-r,a+r,-b);s.lineTo(a+r,b);s.quadraticCurveTo(a+r,b+r,a,b+r);s.lineTo(-a,b+r);s.quadraticCurveTo(-a-r,b+r,-a-r,b);s.lineTo(-a-r,-b);s.quadraticCurveTo(-a-r,-b-r,-a,-b-r);const v=Math.min(.012,h/3),e=new T.ExtrudeGeometry(s,{depth:h-2*v,bevelEnabled:true,bevelSize:v*.8,bevelThickness:v,bevelSegments:5,curveSegments:10});e.rotateX(-Math.PI/2);e.translate(0,v,0);return mesh(e,m,g)};
// Pull-up rig
const BAR=2.2;
PROPS.rig=()=>{const g=new T.Group(),x=.64;for(const z of[-.6,.6]){cyl(V(x,.02,z),V(x,BAR+.06,z),.024,steel,g);cyl(V(x-.62,.022,z),V(x+.2,.022,z),.022,steel,g);for(const e of[-.62,.2]){const c=mesh(new T.SphereGeometry(.0235,16,12),rubber,g);c.position.set(x+e,.022,z)}
 cyl(V(x-.3,.03,z),V(x,.36,z),.012,steel,g);cyl(V(x,BAR,z),V(0,BAR,z),.0165,steel,g);cyl(V(x,BAR-.3,z),V(x-.3,BAR,z),.012,steel,g);const c=mesh(new T.SphereGeometry(.0175,16,12),steel,g);c.position.set(0,BAR,z);const t=mesh(new T.CylinderGeometry(.0255,.0255,.03,20),tabM,g);t.position.set(x,BAR-.36,z)}
 cyl(V(0,BAR,-.6),V(0,BAR,.6),.0145,steel,g,24);cyl(V(x,BAR+.03,-.6),V(x,BAR+.03,.6),.016,steel,g);return{g}};
// Rings on straps, following the hands
PROPS.rings=()=>{const g=new T.Group(),R2=[1,-1].map(s=>({s,ring:mesh(new T.TorusGeometry(.098,.0135,16,56),wood,g),a:cyl(V(0,0,0),V(0,1,0),1,strapM,g,8)}));return{g,update(S){for(const r of R2){const b=S.arms[r.s>0?'R':'L'].bar,A=V(0,BAR,r.s*.13),d=A.clone().sub(b).normalize(),c=b.clone().addScaledVector(d,.098),z=S.arms[r.s>0?'R':'L'].axis.clone();z.addScaledVector(d,-z.dot(d)).normalize();const n=z.clone().cross(d);r.ring.position.copy(c);r.ring.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(z,d,n));const p=c.clone().addScaledVector(d,.1),l=A.clone().sub(p);r.a.scale.set(.012,l.length(),.0035);r.a.position.copy(p).addScaledVector(l,.5);r.a.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(z,d,n))}}}};
PROPS.bell=(o={})=>{const b=makeBell(o.k||1);return{g:b,update(S){const p=o.at(S);b.position.copy(p.c);b.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(p.up.clone().cross(p.z).normalize(),p.up,p.z))}}};
PROPS.box=(o)=>{const g=new T.Group(),b=rbox(o.w,o.h,o.d,.03,padM,g);b.position.set(o.x,0,o.z||0);const t=rbox(o.w-.04,.008,o.d-.04,.02,rubber,g);t.position.set(o.x,o.h-.002,o.z||0);return{g}};
PROPS.post=(o)=>{const g=new T.Group();cyl(V(o.x,0,o.z),V(o.x,1.5,o.z),.019,steel,g);const c=mesh(new T.CylinderGeometry(.11,.12,.02,40),steel,g);c.position.set(o.x,.01,o.z);const e=mesh(new T.SphereGeometry(.0195,16,12),tabM,g);e.position.set(o.x,1.5,o.z);return{g}};
PROPS.towel=()=>{const g=new T.Group(),b=rbox(.2,.012,.34,.03,towelM,g);return{g,update(S){b.position.set((S.legs.R.ankle.x+S.legs.L.ankle.x)/2+.03,0,0)}}};
PROPS.lane=()=>{const g=new T.Group(),q=[];for(let i=0;i<5;i++)q.push(rbox(.035,.006,.62,.003,tabM,g));return{g,update(S){q.forEach((b,i)=>{const x=(i-2)*.42+.21-((S.walk||0)%1)*.42;b.position.set(x,0,0);b.scale.z=Math.max(.001,clamp((.98-Math.abs(x))/.25,0,1))})}}};
PROPS.dipbars=(o)=>{const g=new T.Group();for(const z of[-o.z,o.z]){cyl(V(-.34,o.y,z),V(.34,o.y,z),.019,steel,g);for(const x of[-.3,.3]){cyl(V(x,0,z),V(x,o.y,z),.021,steel,g);cyl(V(x,.02,z),V(x,.02,z+Math.sign(z)*.2),.021,steel,g)}cyl(V(-.3,.02,z),V(.3,.02,z),.021,steel,g);for(const x of[-.34,.34]){const c=mesh(new T.SphereGeometry(.0205,16,12),tabM,g);c.position.set(x,o.y,z)}}return{g}};
PROPS.mat=(o)=>{const g=new T.Group(),b=rbox(o.w,.012,o.d,.04,std(0x2b3239,.95),g);b.position.set(o.x,0,0);return{g}};
/* ---------- Hands, in their own frame: y runs from the forearm to the grip, x is where the palm faces ---------- */
const HAND={};
{const c=[],arc=(z,r,q,from,to,r1)=>{const n=9,p=i=>{const a=lerp(from,to,i/n)*Math.PI/180;return[q*Math.cos(a),q*Math.sin(a),z*lerp(1.0,.93,i/n),lerp(r,r1,(i/n)**2)]};for(let i=0;i<n;i++)c.push([...p(i),...p(i+1)])};
// Curled fingers follow one smooth arc around the handle; the palm is a broad pad behind it
[[-.0305,.0106],[-.0102,.0111],[.0099,.0107],[.0288,.0095]].forEach(([z,r])=>arc(z,r,.0274,196,-44,r*.86));
c.push([-0.003,-0.082,-0.009,0.0169,-0.0215,-0.026,-0.024,0.0149],[-0.003,-0.082,0.009,0.0169,-0.0215,-0.026,0.022,0.0139],[-0.003,-0.08,0,0.0174,-0.022,-0.028,0,0.0149],[-0.0225,-0.03,-0.025,0.0139,-0.027,-0.004,-0.028,0.0109],[-0.0225,-0.03,0.022,0.0129,-0.027,-0.004,0.026,0.0096],[-0.0225,-0.03,0,0.0139,-0.027,-0.004,0,0.0109],[-0.002,-0.06,0.012,0.0144,-0.006,-0.034,0.018,0.0119]);
c.push([-0.001,-0.066,-0.02,0.0164,0.014,-0.046,-0.039,0.0132],[0.014,-0.046,-0.039,0.0132,0.031,-0.021,-0.043,0.011],[0.031,-0.021,-0.043,0.011,0.035,0.004,-0.037,0.0096]);
HAND.fist=solid(c,.0027,.0028,skinM,new T.Group()).geometry;
const f=[[-.003,-.056,-.01,.0185,-.002,.008,-.026,.0145],[-.003,-.056,.01,.0185,-.002,.006,.024,.0135],[-.003,-.05,0,.0185,-.002,.01,0,.015]];
[[-.0295,.07,.0112],[-.01,.08,.0117],[.0095,.075,.0113],[.0275,.058,.0099]].forEach(([z,l,r])=>f.push([-.001,.008,z*.95,r+.0012,.003,.012+l*.55,z*1.01,r],[.003,.012+l*.55,z*1.01,r,.008,.012+l,z*1.02,r*.84]));
f.push([-.001,-.04,-.02,.0172,.005,-.006,-.046,.013],[.005,-.006,-.046,.013,.008,.02,-.052,.0108]);
HAND.flat=solid(f,.0032,.0032,skinM,new T.Group()).geometry}
/* ---------- Figure ---------- */
const fig=new T.Group();scene.add(fig);
const bodyG=new T.Group(),neck=new T.Group();fig.add(bodyG);bodyG.add(neck);neck.position.set(-.02,.462,0);neck.scale.setScalar(1.15);neck.add(HEAD);fig.add(SHOE.R,SHOE.L);
const hands={R:mesh(HAND.fist,skinM,fig),L:mesh(HAND.fist,skinM,fig)};
let skin=null,props=[],move=null,bindInv=null;const cache=new Map();
const arr=a=>a.isVector3?a.clone():V(...a);
function solve(S){// S: hip, pitch, head, legs, arms -> bones
  const hip=arr(S.hip),e=new T.Euler(S.roll||0,S.yaw||0,-(S.pitch||0),'YXZ');bodyG.position.copy(hip);if(S.ori){const y=arr(S.ori.up).normalize(),x=arr(S.ori.front);x.addScaledVector(y,-x.dot(y)).normalize();bodyG.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,x.clone().cross(y)))}else bodyG.rotation.copy(e);
  bodyG.updateMatrix();bone.pel.copy(bodyG.matrix);bone.mid.copy(bodyG.matrix);
  if(S.bend){const j=(y,m)=>m.clone().multiply(new T.Matrix4().makeTranslation(0,y,0)).multiply(new T.Matrix4().makeRotationZ(-S.bend/2)).multiply(new T.Matrix4().makeTranslation(0,-y,0));bone.mid.copy(j(.1,bone.pel));j(.23,bone.mid).decompose(bodyG.position,bodyG.quaternion,V());bodyG.updateMatrix()}
  bone.body.copy(bodyG.matrix);neck.rotation.set(0,0,S.head??(S.pitch||0)*.75,'YZX');
  if(S.look){const t=arr(S.look.at).applyMatrix4(bodyG.matrix.clone().invert()).sub(V(.02,.62,0)),w=S.look.w??1;neck.rotation.y=w*clamp(Math.atan2(-t.z,Math.max(.05,t.x)),-1.2,1.2);neck.rotation.z=lerp(neck.rotation.z,clamp(Math.atan2(t.y,Math.hypot(t.x,t.z)),-.7,.75),w)}
  bone.hd.copy(bodyG.matrix).multiply(new T.Matrix4().makeRotationFromEuler(neck.rotation).setPosition(neck.position));
  const W=p=>p.applyMatrix4(bodyG.matrix),WP=p=>p.applyMatrix4(bone.pel),dir=(x,y,z)=>V(x,y,z).transformDirection(bodyG.matrix);
  for(const k of['R','L']){const s=k==='R'?1:-1,l=S.legs[k],h=WP(V(0,0,s*.088)),n=l.ankle=arr(l.ankle),r=mid(h,n,L.th,L.sh,arr(l.pole));frame(bone['th'+k],h,r.j.clone().sub(h),r.p);frame(bone['sh'+k],r.j,n.clone().sub(r.j),r.p);
    SHOE[k].position.copy(n);SHOE[k].quaternion.setFromRotationMatrix(frame(new T.Matrix4(),n,arr(l.toe),arr(l.up||[0,1,0])));
    J['knee'+k]=r.j.clone().addScaledVector(r.p,.055);J['foot'+k]=V(0,.06,0).applyQuaternion(SHOE[k].quaternion).add(n);J['heel'+k]=V(-.05,-.06,0).applyQuaternion(SHOE[k].quaternion).add(n);J['toe'+k]=V(-.05,.16,0).applyQuaternion(SHOE[k].quaternion).add(n);J['hip'+k]=h.clone().add(dir(-.02,.02,s*.05));J['calf'+k]=n.clone().lerp(r.j,.7);
    const a=S.arms[k],o=a.sh||[0,0,0],c=W(V(-.006+o[0],.425+o[1],s*(.182+o[2]))),y=arr(a.y).normalize(),x=arr(a.palm);x.addScaledVector(y,-x.dot(y)).normalize();const g=a.bar=arr(a.at),z=x.clone().cross(y),flat=a.type==='flat',w=V(),z0=z.clone();let q;
    for(let i=0;i<5;i++){w.copy(g).addScaledVector(y,flat?-.052:-.08);if(!flat)w.addScaledVector(x,-.006);q=mid(c,w,L.ua,L.fa,arr(a.pole));if(flat||a.rigid)break;const f=w.clone().sub(q.j).normalize();z.copy(z0).addScaledVector(f,-f.dot(z0)*(a.free||a.tilt||0)).normalize();y.copy(f).addScaledVector(z,-f.dot(z)).normalize();x.copy(y).cross(z)}
    w.copy(g).addScaledVector(y,flat?-.052:-.08);if(!flat)w.addScaledVector(x,-.006);q=mid(c,w,L.ua,L.fa,arr(a.pole));a.axis=z;a.wrist=w;a.y=y;const bi=arr(a.front||dir(1,0,0));bone['sc'+k].copy(bodyG.matrix).setPosition(c);frame(bone['ua'+k],c,q.j.clone().sub(c),bi);frame(bone['fa'+k],q.j,w.clone().sub(q.j),x);
    const H=hands[k];H.geometry=HAND[a.type||'fist'];H.position.copy(g);H.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));H.scale.z=s;J['elbow'+k]=q.j;J['hand'+k]=g.clone();J['shoulder'+k]=c}
  J.chest=W(V(.12,.36,0));J.back=W(V(-.11,.33,0));J.belly=W(V(.1,.13,0));J.chin=bodyG.localToWorld?V(.07,.55,0).applyMatrix4(bodyG.matrix):0;J.hips=WP(V(-.1,.02,0));J.low=V(-.09,.12,0).applyMatrix4(bone.mid);
  return S}
function build(m){// The skin is made in this exercise's middle position, so nothing has to bend far from it
  if(cache.has(m.id))return cache.get(m.id);
  solve(m.pose(m.bind??.5,m.bindMode||'ok'));setMuscles();
  const lo=[9,9,9],hi=[-9,-9,-9];for(const v of[...uA,...uB])[v.x,v.y,v.z].forEach((x,i)=>{lo[i]=Math.min(lo[i],x-v.w-.04);hi[i]=Math.max(hi[i],x+v.w+.04)});
  const f0=field(uA,uB,K),geo=nets(f0,lo,hi,.0118),q=geo.attributes.position,n=q.count,bi=new Float32Array(n*4),bw=new Float32Array(n*4),hot=new Float32Array(n),cloth=new Float32Array(n*3),inv=BONES.map(b=>bone[b].clone().invert()),v=V(),sh=[],isHot=P.map(p=>{const h=m.hot[p.grp];return h===true||h===p.side});
  const hipHot={R:P.some((p,i)=>isHot[i]&&p.grp==='glutes'&&p.side==='R'),L:P.some((p,i)=>isHot[i]&&p.grp==='glutes'&&p.side==='L')};
  for(let i=0;i<n;i++){v.fromBufferAttribute(q,i);f0(v.x,v.y,v.z,sh);const w=new Array(BONES.length).fill(0);let S=0,Hq=0,Sq=0,Aq=0,Fq=0;P.forEach((p,j)=>{const[d,h]=sh[j],e=Math.exp(-d/.022),e2=Math.exp(-d/.009);w[p.b]+=e*(1-h);w[p.c]+=e*h;S+=e;Sq+=e2;if(isHot[j])Hq+=e2;if(p.c>4&&p.c<9)Aq+=e2;if(p.b>6&&p.b<9)Fq+=e2});
    const o=w.map((x,j)=>[x/S,j]).sort((a,b)=>b[0]-a[0]).slice(0,4),t=o.reduce((a,b)=>a+b[0],0);o.forEach(([x,j],k)=>{bi[i*4+k]=j;bw[i*4+k]=x/t});hot[i]=1.7*Hq/(Sq+.7*Hq);
    const L0=j=>v.clone().applyMatrix4(inv[j]),l=L0(0),leg=w[1]+w[2]+w[3]+w[4],k=w[1]+w[3]>w[2]+w[4]?1:2,y=L0(k).y,sy=L0(k+2).y,u=L0(w[5]+w[7]>w[6]+w[8]?5:6).y,sd=k===1?1:-1;
    if(hipHot[k===1?'R':'L']&&Aq<Sq*.05)hot[i]=Math.max(hot[i],ss(.04,.075,l.z*sd)*ss(.17,.1,y)*ss(.08,.03,l.y)*(m.hot.quads?1:ss(.03,-.01,l.x)));
    const arm=ss(.3,.05,Aq/Sq),H=m.hot; // broad back and belly areas, so the highlight has clean edges
    if(H.lats||H.back)hot[i]=Math.max(Math.min(hot[i],Math.max(ss(.07,.01,l.x),ss(.25,.5,Aq/Sq))),arm*ss(.035,-.02,l.x)*(H.lats?ss(.13,.2,l.y):ss(.24,.31,l.y))*ss(.5,.45,l.y)*(1-.0*l.z));
    if(H.abs)hot[i]=Math.max(hot[i],arm*ss(.03,.065,l.x)*ss(1.25,.7,(l.z/.088)**4+((l.y-.178)/.145)**4));
    if(H.pecs)hot[i]=Math.max(hot[i],ss(.3,.12,Aq/Sq)*ss(.015,.05,l.x)*ss(.235,.285,l.y)*ss(.45,.41,l.y)*(H.pecs===true?1:ss(-.004,.014,l.z)));
    if(H.obl)hot[i]=Math.max(hot[i],arm*ss(.045,.08,l.z*(H.obl==='L'?-1:1))*ss(.075,.045,Math.abs(l.x-.01))*ss(.05,.1,l.y)*ss(.3,.24,l.y));
    const q3=L0(k),kn=k===1?'R':'L',on=g=>H[g]===true||H[g]===kn,md=q3.z*sd;
    if(H.quads||H.hams||H.glutes){const area=Math.max(on('quads')?ss(-.034,.016,q3.x)*ss(-.07,0,y)*ss(.41,.32,y)*lerp(ss(.09,.045,md),1,ss(.1,.2,y)):0,on('hams')?ss(.016,-.034,q3.x)*ss(.02,.1,y)*ss(.41,.32,y):0,on('glutes')?ss(.02,-.02,q3.x)*ss(.2,.12,y):0);hot[i]=lerp(hot[i],area*ss(.62,.4,(w[3]+w[4])/S),ss(.25,.55,leg/S))}
    const shirt=Math.min(Math.hypot(l.x+.022,l.y-.53,l.z)-.104,l.y-.028,.036-.11*leg/S,Aq>Sq*.5?(Fq>Aq*.5?-.2:.15-u):1);
    let shorts=Math.min(.1-l.y,.225-y);if(w[3]+w[4]>S*.5||Aq>Sq*.5)shorts=-.2;cloth.set([shirt,shorts,w[3]+w[4]>S*.6?sy-.315:-.2],i*3)}
  for(const[k,a,z]of[['bi',bi,4],['bw',bw,4],['hot',hot,1],['cloth',cloth,3],['normal',new Float32Array(n*3),3]])geo.setAttribute(k,new T.BufferAttribute(a,z));
  const r={geo,inv};cache.set(m.id,r);return r}
const spare={R:new T.Mesh()};
return{scene,fig,J,bones:bone,uA,uB,P,hands,key,rim,T,makeBell,props:PROPS,
 load(m){move=m;POD.forEach(o=>o.position.x=m.cam.x||0);if(skin)fig.remove(skin);props.forEach(p=>fig.remove(p.g));const b=build(m);bindInv=b.inv;skin=mesh(b.geo,skinMat,fig);skin.frustumCulled=false;skin.customDepthMaterial=depthMat;props=(m.props||[]).map(([n,o])=>PROPS[n](o));props.forEach(p=>fig.add(p.g))},
 pose(d,mode,glow=1){const S=solve(move.pose(d,mode));setMuscles();BONES.forEach((b,i)=>U.D.value[i].multiplyMatrices(bone[b],bindInv[i]));U.glow.value=glow;props.forEach(p=>p.update&&p.update(S));return S},
 mirror(on){fig.scale.z=on?-1:1;}}
}

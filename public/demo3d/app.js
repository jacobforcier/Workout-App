/* Page: picker, camera, playback and cues for the exercises in moves.js */
{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],stage=$('#stage'),fail=m=>{$('#load').textContent=m};let R;
if(!window.THREE)fail("The 3D figure couldn't load. Check your connection and reopen the page.");
else try{R=new T.WebGLRenderer({antialias:true,alpha:true})}catch(e){fail('This browser can’t show 3D graphics.')}
if(R)setTimeout(()=>{
R.setPixelRatio(Math.min(devicePixelRatio,2));R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;R.toneMapping=T.ACESFilmicToneMapping;
const st=createStudio(R),cam=new T.PerspectiveCamera(27,1,.1,30),IDS=Object.keys(MOVES),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
let M,mode='ok',mirror=false,cue=0,t=0,playing=!calm,speed=1,last=0,dirty=true,clock=0,TOT=1,WT=1;
const C={az:.62,el:.15},goal={az:.62,el:.15};let gliding=false,drag=null;
const VIEW={side:[0,.1],front:[1.45,.12],angle:[.62,.17],back:[-.6,.17]};
const press=(sel,b)=>$$(sel).forEach(x=>x.setAttribute('aria-pressed',x===b));
function view(v,snap){const[a,e]=(M.view||VIEW)[v];goal.az=mirror?Math.PI-a:a;goal.el=e;while(goal.az-C.az>Math.PI)goal.az-=2*Math.PI;while(goal.az-C.az<-Math.PI)goal.az+=2*Math.PI;gliding=!snap;if(snap)Object.assign(C,goal);$$('#views button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===v))}
const tgt=V();
function place(sway){const w=stage.clientWidth,h=stage.clientHeight,az=C.az+sway,k2=2*Math.tan(13.5*Math.PI/180),c=M.cam,D=Math.max(c.h/(k2*Math.max(.62,(h-150)/h)),c.w/(k2*w/h)+.5);tgt.set(c.x||0,c.y+.02,0);cam.position.set(tgt.x+Math.sin(az)*Math.cos(C.el)*D,tgt.y+Math.sin(C.el)*D,Math.cos(az)*Math.cos(C.el)*D);cam.lookAt(tgt);
  const k=C.az-.75,r=C.az+2.5,q=V(tgt.x,Math.min(tgt.y,1.05),0);st.key.position.set(q.x+Math.sin(k)*2.8,q.y+3.4,Math.cos(k)*2.8);st.key.target.position.copy(q);const s=st.key.shadow.camera,z=Math.max(1.45,c.h*.62);if(s.top!==z){s.top=z;s.bottom=-z;s.left=-z;s.right=z;s.updateProjectionMatrix()}st.rim.position.set(q.x+Math.sin(r)*3,2.2,Math.cos(r)*3);st.rim.target.position.copy(q)}
const ease=x=>x*x*x*(x*(6*x-15)+10);
function rep(t){const p=M.phases;let i=0;while(i<p.length-1&&t>=p[i][1])t-=p[i++][1];const f=clamp(t/p[i][1]),e=M.linear?f:M.swing?(1-Math.cos(Math.PI*f))/2:ease(f)*.3+ss(0,1,f)*.7;return{i,f,n:Math.max(1,Math.ceil(p[i][1]-t-1e-6)),d:lerp(p[i][2],p[i][3],e)}}
const wt=p=>p[4]||Math.max(p[1],1.25);
const toBar=r=>{let a=0;for(let i=0;i<r.i;i++)a+=wt(M.phases[i]);return(a+wt(M.phases[r.i])*r.f)/WT},fromBar=x=>{let a=x*WT,o=0;for(const p of M.phases){if(a<=wt(p))return Math.min(TOT-.001,o+a/wt(p)*p[1]);a-=wt(p);o+=p[1]}return TOT-.001};
const ICON={p:'<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',s:'<svg viewBox="0 0 24 24"><path d="M7 4l14 8-14 8z"/></svg>'};
const ui=()=>{$('#play').innerHTML=playing?ICON.p:ICON.s;$('#play').setAttribute('aria-label',playing?'Pause':'Play');stage.classList.toggle('bad',mode!=='ok');$$('#cues button').forEach((b,i)=>b.setAttribute('aria-pressed',mode==='ok'&&i===cue));dirty=true};
const cats=[...new Set(IDS.map(i=>MOVES[i].cat))];
$('#pick').innerHTML=cats.map(c=>`<optgroup label="${c}">${IDS.filter(i=>MOVES[i].cat===c).map(i=>`<option value="${i}">${MOVES[i].name}</option>`).join('')}</optgroup>`).join('');
const ORDER=cats.flatMap(c=>IDS.filter(i=>MOVES[i].cat===c));
let segs=[],fills=[];
function open(id,push){if(!MOVES[id])id='bulgarian_split_squat';M=MOVES[id];mode='ok';cue=0;t=calm?M.phases[0][1]:0;st.load(M);if(!M.sided)mirror=false;st.mirror(mirror);
  $('#pick').value=id;$('#name').textContent=M.name;$('#mus').textContent=M.muscles[0].toUpperCase()+M.muscles.slice(1);$('#musn').textContent=`Orange shows the main muscles working: ${M.muscles}.`;
  $('#cues').innerHTML=M.cues.map((c,i)=>`<li><button data-c="${i}"><b>${c[1]}</b><span>${c[2]}</span></button></li>`).join('');
  const b=Object.entries(M.bad);$('#modew').hidden=!b.length;$('#modes').innerHTML='<button data-m="ok" aria-pressed="true">Correct</button>'+b.map(([k,v])=>`<button data-m="${k}" aria-pressed="false">${v[0]}</button>`).join('');$('#legw').hidden=!M.sided;$('#legw h2').textContent=M.sided==='side'?'Working side':'Working leg';press('#legs button',$(`#legs [data-l="${mirror?1:0}"]`));
  TOT=M.phases.reduce((a,p)=>a+p[1],0);WT=M.phases.reduce((a,p)=>a+wt(p),0);$$('#time div').forEach(d=>d.remove());$('#scrub').insertAdjacentHTML('beforebegin',M.phases.map(p=>`<div style="flex:${wt(p)}"><span>${p[0]}</span><i><b></b></i></div>`).join(''));segs=$$('#time div');fills=$$('#time b');
  view(M.start||'angle',true);if(push)history.replaceState(null,'','#'+id.replace(/_/g,'-'));ui()}
const step=n=>open(ORDER[(ORDER.indexOf(M.id)+n+ORDER.length)%ORDER.length],true);
$('#pick').onchange=e=>open(e.target.value,true);$('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1);
addEventListener('hashchange',()=>open(location.hash.slice(1).replace(/-/g,'_')));
$('#play').onclick=()=>{playing=!playing;ui()};$('#slow').onclick=e=>{speed=speed===1?.5:1;e.target.setAttribute('aria-pressed',speed<1)};
$('#scrub').oninput=e=>{playing=false;t=fromBar(e.target.value/1000);ui()};
$('#views').onclick=e=>{e.target.dataset.v&&view(e.target.dataset.v);dirty=true};
$('#cues').onclick=e=>{const b=e.target.closest('button');if(!b)return;cue=+b.dataset.c;mode='ok';press('#modes button',$('#modes [data-m=ok]'));view(M.cues[cue][3]);ui()};
$('#modes').onclick=e=>{const m=e.target.dataset.m;if(!m)return;mode=m;press('#modes button',e.target);view(M.bad[m]?M.bad[m][3]:M.start||'angle');ui()};
$('#legs').onclick=e=>{const l=e.target.dataset.l;if(!l)return;const v=$('#views [aria-pressed=true]')?.dataset.v||'angle';mirror=l==='1';st.mirror(mirror);press('#legs button',e.target);view(v,true);ui()};
stage.onpointerdown=e=>{if(e.target.closest('button,select'))return;drag=[e.clientX,e.clientY];stage.setPointerCapture(e.pointerId)};
stage.onpointermove=e=>{if(!drag)return;C.az-=(e.clientX-drag[0])*.009;C.el=clamp(C.el+(e.clientY-drag[1])*.004,.0,.8);drag=[e.clientX,e.clientY];gliding=false;press('#views button',null);dirty=true};
stage.onpointerup=stage.onpointercancel=()=>drag=null;
const size=()=>{R.setSize(stage.clientWidth,stage.clientHeight);cam.aspect=stage.clientWidth/stage.clientHeight;cam.updateProjectionMatrix();dirty=true};
const tag=$('#tag'),dot=$('#dot'),pv=V();
function draw(){const r=rep(t);st.pose(r.d,mode,M.still?1:lerp(.66,1,ss(.02,.6,M.phases[r.i][1]<1.5?1:r.d)));place(calm||drag||!playing?0:Math.sin(clock*.45)*.045);R.render(st.scene,cam);
  $('#num').textContent=r.n;$('#arc').setAttribute('stroke-dasharray',`${r.f*100} 100`);
  segs.forEach((s,i)=>{s.classList.toggle('on',i===r.i);fills[i].style.width=(i<r.i?100:i===r.i?r.f*100:0)+'%'});$('#scrub').value=toBar(r)*1000;
  const b=M.bad[mode],[jn,txt]=b?[b[1],b[2]]:[M.cues[cue][0],M.cues[cue][4]];pv.copy(st.J[jn]);if(mirror)pv.z*=-1;pv.project(cam);
  const w=stage.clientWidth,h=stage.clientHeight,x=(pv.x+1)/2*w,y=(1-pv.y)/2*h,show=!b||(r.d>=b[4]&&r.d<=b[5]);dot.hidden=tag.hidden=!show;
  if(show){dot.style.transform=`translate(${x}px,${y}px)`;if(tag.textContent!==txt)tag.textContent=txt;const tw=tag.offsetWidth,th=tag.offsetHeight,right=x+20+tw<w-8&&x>w*.42;tag.style.transform=`translate(${clamp(right?x+20:x-20-tw,8,w-tw-8)}px,${clamp(y+(jn.startsWith('heel')?14:jn.startsWith('knee')&&!right?34:-th/2),8,h-th-76)}px)`}}
let slowN=0,frames=0;
function loop(now){const raw=now-last,dt=Math.min(.05,raw/1000);last=now;if(playing&&!document.hidden&&raw<400){frames++;if(raw>45)slowN++;if(frames===60){if(slowN>30&&R.getPixelRatio()>1.5){R.setPixelRatio(Math.max(1.5,R.getPixelRatio()-.5));size()}frames=slowN=0}}
  if(playing){t=(t+dt*speed)%TOT;clock+=dt;dirty=true}
  if(gliding){const k=1-Math.exp(-dt*6);C.az+=(goal.az-C.az)*k;C.el+=(goal.el-C.el)*k;dirty=true;if(Math.abs(goal.az-C.az)<.002&&Math.abs(goal.el-C.el)<.002)gliding=false}
  if(dirty&&!document.hidden){dirty=false;draw()}requestAnimationFrame(loop)}
stage.prepend(R.domElement);$('#load').remove();
open(location.hash.slice(1).replace(/-/g,'_')||'pull_up');const ro=new ResizeObserver(size);ro.observe(stage);size();draw();requestAnimationFrame(loop);
window.demo={ids:ORDER,set:o=>{playing=false;if(o.id)open(o.id);if(o.t!=null)t=o.t;if(o.v)view(o.v,true);if(o.m)mode=o.m;if(o.c!=null)cue=o.c;ui();draw()}};
},30);
}

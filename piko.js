(function(){
 'use strict';
 const ease=x=>(1-Math.cos(Math.PI*Math.min(1,Math.max(0,x))))/2;
 const pulse=(t,peak,end)=>ease(t/peak)*(1-ease((t-peak)/(end-peak)));
 const range=(min,max)=>min+Math.random()*(max-min);
 // 每套衣服的領口線（% 座標），線以下畫在頭的前面
 const LINE={
  sport:'0% 34.8%,26.7% 33.3%,29.5% 32.8%,31.4% 33.3%,34.1% 33.7%,41.4% 33.7%,44.1% 33.3%,46% 32.9%,48.7% 33.7%,100% 34.8%',
  khaki:'0% 34.8%,26.7% 32.6%,29% 31.4%,30.7% 31.6%,32.5% 32.8%,42.5% 32.9%,44.5% 31.7%,46.6% 31.9%,48.7% 33.3%,100% 34.8%',
  hoodie:'0% 34.8%,16.2% 34.8%,19.6% 32.5%,23.8% 31.9%,29.7% 32%,32.5% 33.2%,43% 33.3%,46% 32.5%,49.3% 31.7%,55% 32.6%,59.2% 34.8%,100% 34.8%',
  bag:'0% 34.8%,18.9% 34.8%,20.2% 31.9%,23.8% 31.6%,27.8% 32.3%,38.3% 32.8%,46.6% 32.3%,49.8% 31.3%,55% 31.9%,65.5% 33.3%,100% 34.8%'};
 function create({base='piko/'}={}){
  const el=document.createElement('div');
  el.className='pk2-rig'; el.tabIndex=0;
  el.setAttribute('role','button'); el.setAttribute('aria-label','Piko');
  function add(parent,name,img=false,x=0,y=0){
   const node=document.createElement(img?'img':'div');
   node.className='pk2-'+name+(img||name==='torso'||name==='face'?' pk2-layer':'');
   if(img){ node.alt=''; node.draggable=false; node.src=base.replace(/\/?$/,'/')+name+'.webp'; }
   if(x||y)node.style.transformOrigin=x/6.22+'% '+y/9+'%';
   parent.append(node);return node;
  }
  add(el,'shadow');
  const tail=add(el,'tail',true,405,640);
  const legs=add(el,'legs',true);
  const torso=add(el,'torso',false,240,735);
  const neck=add(torso,'neck',true);
  const face=add(torso,'face',false,245,290);
  const ears=[add(face,'ear-l',true,145,143),add(face,'ear-r',true,316,143)];
  add(face,'head',true);
  const half=add(face,'half',true),blink=add(face,'blink',true);
  const body=add(torso,'body',true);
  const light=add(torso,'light'),ring=add(torso,'ring');
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  let dead=false,seen=true,running=false,raf=0,last=null,t=0;
  let nextBlink=range(3,6),nextEar=range(4,8),side=0,start=-10,queued=false;
  const phase=Array.from({length:4},()=>range(0,Math.PI*2));
  const wave=(i,period)=>Math.sin(t*2*Math.PI/period+phase[i]);
  function draw(still=false){
   const age=t-start;
   const hit=still?0:pulse(age,.38,1.6);
   const breath=still?0:wave(0,4.04);
   const sway=still?0:.68*wave(1,6.13);
   // Shear around the shins keeps both soles locked, even on reaction.
   torso.style.transform='skewX('+(-sway-2*hit)+'deg) scaleY('+(1+.0038*breath)+')';
   tail.style.transform='rotate('+(still?0:4.75*wave(2,3.53)+8*pulse(age,.43,1.11)-3*pulse(age-.72,.39,.88))+'deg)';
   face.style.transform='rotate('+(still?0:1.32*wave(3,7.26))+'deg)';
   const e=t-nextEar;
   const twitch=still?0:5*pulse(e,.085,.25)-1.7*pulse(e-.16,.09,.27);
   ears[0].style.transform='rotate('+(6*hit+(side===0?twitch:0))+'deg)';
   ears[1].style.transform='rotate('+(-6*hit-(side===1?twitch:0))+'deg)';
   const b=still?0:ease((t-nextBlink)/.06)*(1-ease((t-nextBlink-.083)/.075));
   half.style.opacity=ease(b*2)*(1-ease((b-.72)/.28));
   blink.style.opacity=ease((b-.44)/.45);
   light.style.opacity=still?0:.2+.14*Math.sin(t*2*Math.PI/2.6+.8)+.61*hit;
   ring.style.opacity=still?0:.82*pulse(age-.12,.28,1.36);
   ring.style.transform='scale('+(.23+1.34*ease((age-.12)/1.36))+')';
  }
  function frame(now){
   if(!running)return;
   if(last!==null)t+=Math.min(.066,(now-last)/1000);
   last=now;
   if(t-nextBlink>.16)nextBlink=t+range(2.85,5.83);
   if(t-nextEar>.44){nextEar=t+range(3.57,7.54);side=1-side}
   if(queued&&t-start>=1.6){start=t;queued=false}
   draw();raf=requestAnimationFrame(frame);
  }
  const reduced=()=>media.matches||document.documentElement.classList.contains('still');
  function pause(){running=false;cancelAnimationFrame(raf);last=null}
  function sync(){
   if(dead)return;
   if(reduced()){pause();start=-10;queued=false;draw(true);return}
   if(!el.isConnected||document.hidden||!seen){pause();return}
   if(!running){running=true;raf=requestAnimationFrame(frame)}
  }
  function react(){
   if(dead||reduced())return;
   // Merge repeated taps into one follow-up without snapping the pose.
   if(t-start<1.6)queued=true;else start=t;
   sync();
  }
  function key(ev){if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();if(!ev.repeat)react()}}
  const io=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    seen=entries[entries.length-1].isIntersecting;sync();
  }):null;
  if(io)io.observe(el);
  const mo=new MutationObserver(sync);
  mo.observe(document.documentElement,{childList:true,subtree:true});
  const flags=new MutationObserver(sync);
  flags.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  media.addListener(sync);
  document.addEventListener('visibilitychange',sync);
  el.addEventListener('click',react);el.addEventListener('keydown',key);
  // 換衣服：同一張圖分三塊。腳固定不動；身體在頭的後面墊一份；衣領以下在頭的前面再畫一份
  let worn='',parts=[];
  let cap=null;
  // look：例如 'khaki'、'cap'、'khaki cap'
  function dress(look){
   const t=String(look||'').split(' '),hat=t.includes('cap');let name=t.find(n=>LINE[n])||'';
   if(hat&&!cap)cap=add(face,'w-cap',true);if(cap)cap.style.display=hat?'':'none';
   if(name===worn)return;worn=name;
   const show=(list,on)=>{for(const p of parts)p.remove();parts=list;for(const n of [legs,neck,body])n.style.display=on?'none':'';light.style.display=ring.style.display=on&&name!=='bag'?'none':''};
   if(!name)return show([],false);
   const make=clip=>{const i=document.createElement('img');i.className='pk2-layer';i.alt='';i.draggable=false;i.src=base.replace(/\/?$/,'/')+'w-'+name+'.webp';i.style.clipPath=clip;return i};
   const l=make('inset(81.5% 0 0 0)'),a=make('inset(0 0 18.3% 0)'),b=make('polygon('+LINE[name]+',100% 81.7%,0% 81.7%)');
   l.decode().catch(()=>{}).then(()=>{if(dead||worn!==name||!l.naturalWidth)return;el.insertBefore(l,torso);torso.insertBefore(a,face);torso.insertBefore(b,light);show([l,a,b],true)});
  }
  function destroy(){
   dead=true;pause();mo.disconnect();flags.disconnect();if(io)io.disconnect();
   media.removeListener(sync);document.removeEventListener('visibilitychange',sync);
   el.removeEventListener('click',react);el.removeEventListener('keydown',key);el.remove();
  }
  sync();return {el,react,dress,destroy};
 }
 window.PikoRig=Object.freeze({create,sets:Object.keys(LINE),line:n=>LINE[n].split(',').map(p=>p.trim().split(' ').map(parseFloat))});
})();

(function(){
 'use strict';
 const ease=x=>(1-Math.cos(Math.PI*Math.min(1,Math.max(0,x))))/2;
 const pulse=(t,peak,end)=>ease(t/peak)*(1-ease((t-peak)/(end-peak)));
 const range=(min,max)=>min+Math.random()*(max-min);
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
  add(el,'legs',true);
  const torso=add(el,'torso',false,240,735);
  add(torso,'neck',true);
  const face=add(torso,'face',false,245,290);
  const ears=[add(face,'ear-l',true,145,143),add(face,'ear-r',true,316,143)];
  add(face,'head',true);
  const half=add(face,'half',true),blink=add(face,'blink',true);
  add(torso,'body',true);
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
  function destroy(){
   dead=true;pause();mo.disconnect();flags.disconnect();if(io)io.disconnect();
   media.removeListener(sync);document.removeEventListener('visibilitychange',sync);
   el.removeEventListener('click',react);el.removeEventListener('keydown',key);el.remove();
  }
  sync();return {el,react,destroy};
 }
 window.PikoRig=Object.freeze({create});
})();

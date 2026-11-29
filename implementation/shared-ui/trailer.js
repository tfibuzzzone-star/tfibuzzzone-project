/* Native, unmodified YouTube player. No player is loaded until the viewer clicks. */
(() => {
  'use strict';
  const valid = id => /^[A-Za-z0-9_-]{11}$/.test(id || '');
  let panel, bar, frame, title, close, previous, drag;
  function init() {
    if (panel) return;
    panel=document.createElement('aside');panel.className='tfbz-trailer-panel';panel.hidden=true;
    panel.setAttribute('aria-label','Trailer player');panel.setAttribute('role','region');
    bar=document.createElement('div');bar.className='tfbz-trailer-bar';
    title=document.createElement('strong');
    close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','Close trailer');
    bar.append(title,close);panel.append(bar);document.body.append(panel);
    close.addEventListener('click',dismiss);
    bar.addEventListener('pointerdown',e=>{
      if(e.target.closest('button') || e.button!==0) return;
      const rect=panel.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX-rect.left,y:e.clientY-rect.top};
      bar.setPointerCapture(e.pointerId);
    });
    bar.addEventListener('pointermove',e=>{
      if(!drag||drag.id!==e.pointerId)return;
      move(e.clientX-drag.x,e.clientY-drag.y);
    });
    for(const name of ['pointerup','pointercancel','lostpointercapture']) bar.addEventListener(name,()=>{drag=null;});
    window.addEventListener('resize',()=>{if(!panel.hidden && panel.style.left){const r=panel.getBoundingClientRect();move(r.left,r.top);}});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)dismiss();});
  }
  function move(x,y){
    panel.style.right='auto';panel.style.bottom='auto';
    panel.style.left=Math.max(0,Math.min(x,innerWidth-panel.offsetWidth))+'px';
    panel.style.top=Math.max(0,Math.min(y,innerHeight-panel.offsetHeight))+'px';
  }
  function dismiss(){if(frame){frame.remove();frame=null;}panel.hidden=true;drag=null;if(previous?.isConnected)previous.focus();}
  document.addEventListener('click',e=>{
    const b=e.target.closest('button[data-tfbz-video]');if(!b||!valid(b.dataset.tfbzVideo))return;
    e.preventDefault();init();previous=b;if(frame)frame.remove();
    title.textContent=b.dataset.tfbzTitle||'Trailer';
    frame=document.createElement('iframe');frame.title=title.textContent+' — official trailer';
    frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;
    frame.referrerPolicy='strict-origin-when-cross-origin';
    frame.src='https://www.youtube-nocookie.com/embed/'+b.dataset.tfbzVideo+'?autoplay=1&playsinline=1&controls=1&rel=0';
    panel.append(frame);panel.hidden=false;close.focus();
  });
})();

/* No remote requests before explicit user action; no autoplay. */
document.addEventListener('click',function(event){
    const button=event.target.closest('.cd .cd-play');
    if(!button)return;
    const id=button.dataset.video;
    if(!/^[A-Za-z0-9_-]{11}$/.test(id||''))return;
    const player=button.parentElement.querySelector('.cd-player');
    if(!player||player.querySelector('iframe'))return;
    const frame=document.createElement('iframe');
    frame.src='https://www.youtube-nocookie.com/embed/'+id;
    frame.title='Official movie trailer';
    frame.allow='encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen=true;
    frame.referrerPolicy='strict-origin-when-cross-origin';
    player.append(frame);
    button.textContent='Trailer loaded below';
    button.setAttribute('aria-disabled','true');
});

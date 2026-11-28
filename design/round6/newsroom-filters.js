"use strict";
const buttons=[...document.querySelectorAll("button[data-filter]")];
const cards=[...document.querySelectorAll("[data-story-format]")];
const status=document.getElementById("filter-status");
for(const button of buttons){button.addEventListener("click",()=>{const selected=button.dataset.filter;for(const b of buttons)b.setAttribute("aria-pressed",String(b===button));let visible=0;for(const card of cards){card.hidden=selected!=="all"&&card.dataset.storyFormat!==selected;if(!card.hidden)visible++;}status.textContent=visible+" example "+(visible===1?"story":"stories");});}

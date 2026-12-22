// Candidate patch for WordPress page 13. No network or publishing actions.
const fs=require('node:fs');
const assert=require('node:assert/strict');
function normalizeMovieQuery(t){return String(t||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()}
function classifyMovieQuery(t){const raw=String(t||'').trim(),q=normalizeMovieQuery(raw);return {raw,q,mode:raw&&!q?'invalid':q?'search':'all'}}
function replaceOnce(s,a,b){if(s.split(a).length!==2)throw Error("Expected exactly one matching fragment; rebase required");return s.replace(a,b)}
const fixtures=[["RRR","rrr","search"],["Baahubali 2","baahubali 2","search"],["బాహుబలి","బాహుబలి","search"],["ఆర్ఆర్ఆర్","ఆర్ఆర్ఆర్","search"],["RRR తెలుగు","rrr తెలుగు","search"],["Café","cafe","search"],["!!!","","invalid"],["   ","","all"],["1: Nenokkadine","1 nenokkadine","search"],["Ｔｅｌｕｇｕ","telugu","search"]];
for(const [input,q,mode] of fixtures){const a=classifyMovieQuery(input);assert.equal(a.q,q,input);assert.equal(a.mode,mode,input)}
const oldNorm="var norm=function(t){return String(t||'').toLowerCase().normalize('NFKD').replace(/[\\u0300-\\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim()}";
const newNorm="var norm=function(t){return String(t||'').toLowerCase().normalize('NFKD').replace(/[\\u0300-\\u036f]/g,'').normalize('NFC').replace(/[^\\p{L}\\p{M}\\p{N}]+/gu,' ').trim()}";
const oldRender="var run=++seq,q=norm(search.value);grid.replaceChildren();pager.hidden=true;status.textContent='Loading movies…';";
const newRender="var run=++seq,raw=search.value.trim(),q=norm(raw);grid.replaceChildren();pager.hidden=true;if(raw&&!q){status.textContent='Enter a movie title using letters or numbers.';return}status.textContent='Loading movies…';";
if(process.argv.length===4){const original=fs.readFileSync(process.argv[2],'utf8');const candidate=replaceOnce(replaceOnce(original,oldNorm,newNorm),oldRender,newRender);fs.writeFileSync(process.argv[3],candidate,{flag:'wx'});}
console.log('10 query fixtures passed; patch requires exact source matches.');
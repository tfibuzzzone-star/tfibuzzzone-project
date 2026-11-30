// Isolated synthetic execution model; not production orchestrator, no API calls, no real reviewer identities.
function dryRun(){
 const initial=()=>({epoch:1,head:0,owner:"claude-dev",state:"READY",seen:new Set(),reviews:new Set(),hash:null,qa:false,inflight:false,cleared:false,comingSoon:true,events:[]});
 function assert(x,msg){if(!x)throw Error(msg)}
 function claim(s,expected,newOwner){if(s.head!==expected||s.inflight)return false;s.head++;s.epoch++;s.owner=newOwner;return true}
 function message(s,id,epoch){if(s.seen.has(id)||s.epoch!==epoch)return false;s.seen.add(id);return true}
 function dev(s,owner,hash){if(s.owner!==owner||s.state!=="READY")return false;s.hash=hash;s.state="DEV COMPLETE";s.qa=false;s.reviews.clear();return true}
 function qa(s,who,hash,passed){if(s.state!=="DEV COMPLETE"||who===s.owner||hash!==s.hash)return false;s.qa=passed;s.state=passed?"QA PASSED":"READY";return true}
 function review(s,who,hash){if(s.state!=="QA PASSED"||!s.qa||who===s.owner||hash!==s.hash)return false;s.reviews.add(who);return true}
 function release(s,who,hash,staging,backup,authorized){if(who!=="integration"||!authorized||!staging||!backup||s.inflight||!s.qa||s.reviews.size<2||s.hash!==hash||!s.comingSoon)return false;s.state="COMPLETED";return true}
 function ready(){let s=initial();dev(s,"claude-dev","abc");qa(s,"qa","abc",true);review(s,"rev1","abc");review(s,"rev2","abc");return s}
 function rating(n,threshold,cleared,score){return cleared&&Number.isInteger(n)&&n>=threshold&&Number.isFinite(score)&&score>=0&&score<=5?score:null}
 const cases=[
 ["T01 stale competing claim rejected",()=>{let s=initial();assert(claim(s,0,"chatgpt-dev"),"first claim");assert(!claim(s,0,"other"),"stale claim accepted")}],
 ["T02 duplicate messages rejected",()=>{let s=initial();assert(message(s,"a",1),"first");assert(!message(s,"a",1),"duplicate")}],
 ["T03 stale epoch rejected",()=>{let s=initial();claim(s,0,"chatgpt-dev");assert(!message(s,"b",1),"stale message")}],
 ["T04 old author cannot complete after takeover",()=>{let s=initial();claim(s,0,"chatgpt-dev");assert(!dev(s,"claude-dev","abc"),"old author");assert(dev(s,"chatgpt-dev","abc"),"new author")}],
 ["T05 unresolved external write blocks takeover",()=>{let s=initial();s.inflight=true;assert(!claim(s,0,"backup"),"unsafe takeover")}],
 ["T06 QA failure returns work",()=>{let s=initial();dev(s,"claude-dev","abc");assert(qa(s,"qa","abc",false)&&s.state==="READY","not requeued")}],
 ["T07 author cannot self-test as independent QA",()=>{let s=initial();dev(s,"claude-dev","abc");assert(!qa(s,"claude-dev","abc",true),"self QA")}],
 ["T08 author cannot self-review",()=>{let s=ready();assert(!review(s,"claude-dev","abc"),"self review")}],
 ["T09 wrong revision cannot be released",()=>{assert(!release(ready(),"integration","wrong",true,true,true),"wrong revision")}],
 ["T10 duplicate reviewer does not satisfy two approvals",()=>{let s=initial();dev(s,"claude-dev","abc");qa(s,"qa","abc",true);review(s,"rev1","abc");review(s,"rev1","abc");assert(!release(s,"integration","abc",true,true,true),"duplicate reviewer")}],
 ["T11 missing staging blocks release",()=>{assert(!release(ready(),"integration","abc",false,true,true),"staging bypass")}],
 ["T12 missing backup blocks release",()=>{assert(!release(ready(),"integration","abc",true,false,true),"backup bypass")}],
 ["T13 no authority blocks release",()=>{assert(!release(ready(),"integration","abc",true,true,false),"authority bypass")}],
 ["T14 complete eligible synthetic task",()=>{let s=ready();assert(release(s,"integration","abc",true,true,true)&&s.state==="COMPLETED"&&s.comingSoon,"happy path")}],
 ["T15 critic thresholds and clearance",()=>{assert(rating(4,5,true,4)===null&&rating(5,5,true,4)===4&&rating(6,5,true,4)===4&&rating(99,5,false,4)===null,"critic boundary")}],
 ["T16 audience thresholds and clearance",()=>{assert(rating(99,100,true,4)===null&&rating(100,100,true,4)===4&&rating(1000,100,false,4)===null,"audience boundary")}],
 ["T17 invalid score rejected",()=>{assert(rating(5,5,true,6)===null&&rating(5,5,true,NaN)===null,"invalid score")}],
 ["T18 Coming Soon must stay on",()=>{let s=ready();s.comingSoon=false;assert(!release(s,"integration","abc",true,true,true),"coming soon bypass")}]
 ];return cases.map(([test,fn])=>{try{fn();return {test,status:"PASS"}}catch(e){return {test,status:"FAIL",error:e.message}}})
}
const results=dryRun(); console.log(JSON.stringify(results,null,2)); if(results.some(x=>x.status!=='PASS'))process.exitCode=1;

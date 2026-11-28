"""Run against a started sandbox via docker compose exec control; no external writes."""
import os,json,urllib.request,uuid,concurrent.futures
base="http://127.0.0.1:8000/v1/run/"
key=uuid.uuid4().hex
def run(op, request_id=key):
    r=urllib.request.Request(base+op,data=json.dumps({"request_id":request_id,"fixture":True}).encode(),headers={"Content-Type":"application/json","X-Control-Token":os.environ["CONTROL_TOKEN"]})
    with urllib.request.urlopen(r,timeout=15) as resp:return json.load(resp)
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    results=list(pool.map(lambda _:run("claim_demo"),range(2)))
assert results[0]==results[1] and results[0]["result"]["checkpoint_saved"]
m=run("message_demo")["result"];assert m["first_insert"] and m["replay_rejected"]
f=run("failover_demo")["result"];assert f["new_epoch"]==f["old_epoch"]+1 and f["stale_worker_rejected"] and f["checkpoint_preserved"] and f["fixture_completed"]
assert run("release_gate")["result"]["verdict"]=="BLOCKED_ADAPTER"
print("Sandbox replay and simulated failover passed; actual providers and external writes NOT tested.")

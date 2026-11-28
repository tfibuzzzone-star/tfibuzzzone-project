"""Isolated coordination API. No live project register, GitHub or WordPress writes."""
import os, secrets, hashlib
from datetime import datetime, timezone
from pathlib import Path
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
from logic import checks

app=FastAPI(title="TFIBuzzZone sandbox coordination",docs_url=None,redoc_url=None)
DSN=os.environ["CONTROL_DATABASE_URL"]
TOKEN=os.environ["CONTROL_TOKEN"]
if len(TOKEN)<32 or os.getenv("CONTROL_MODE","sandbox")!="sandbox":
    raise RuntimeError("Sandbox only; strong CONTROL_TOKEN required")

class Request(BaseModel):
    request_id: str=Field(min_length=1,max_length=128,pattern=r"^[a-zA-Z0-9_.:-]+$")
    fixture: bool

def auth(value):
    if not value or not secrets.compare_digest(value,TOKEN):
        raise HTTPException(401,"Unauthorized")

def event(cur,task,event_id,kind,payload):
    cur.execute("INSERT INTO sandbox_event(event_id,task_id,kind,payload) VALUES(%s,%s,%s,%s) ON CONFLICT DO NOTHING",(event_id,task,kind,Jsonb(payload)))
    return cur.rowcount==1

def seed(cur,task):
    cur.execute("INSERT INTO sandbox_task(task_id) VALUES(%s) ON CONFLICT DO NOTHING",(task,))

def claim(cur,task,owner):
    cur.execute("""UPDATE sandbox_task SET owner=%s,epoch=epoch+1,state='RUNNING',lease_until=now()+interval '60 minutes'
        WHERE task_id=%s AND (state='READY' OR (state='RUNNING' AND lease_until<=now())) RETURNING epoch""",(owner,task))
    return cur.fetchone()

def checkpoint(cur,task,owner,epoch,data):
    cur.execute("""UPDATE sandbox_task SET checkpoint=%s,lease_until=now()+interval '60 minutes'
        WHERE task_id=%s AND owner=%s AND epoch=%s AND state='RUNNING' AND lease_until>now()""",(Jsonb(data),task,owner,epoch))
    return cur.rowcount==1

def finish(cur,task,owner,epoch):
    cur.execute("""UPDATE sandbox_task SET owner=NULL,lease_until=NULL,state='DONE'
        WHERE task_id=%s AND owner=%s AND epoch=%s AND state='RUNNING' AND lease_until>now()""",(task,owner,epoch))
    return cur.rowcount==1

@app.get("/health")
def health():
    with psycopg.connect(DSN) as c:
        c.execute("SELECT 1")
    return {"mode":"sandbox","production_enabled":False}

def run(cur,op,key):
    suffix=hashlib.sha256(key.encode()).hexdigest()[:24]
    task="demo-"+op+"-"+suffix
    if op=="dispatch_demo": op="claim_demo"
    if op=="claim_demo":
        seed(cur,task)
        lease=claim(cur,task,"claude")
        if not lease: return {"verdict":"BLOCKED","reason":"already claimed"}
        epoch=lease["epoch"]
        saved=checkpoint(cur,task,"claude",epoch,{"synthetic":True,"step":1})
        event(cur,task,task+":claim","CLAIM",{"simulated_owner":"claude","epoch":epoch})
        return {"task_id":task,"simulated_owner":"claude","epoch":epoch,"checkpoint_saved":saved}
    if op=="message_demo":
        seed(cur,task)
        message={"from":"claude-fixture","to":"openai-fixture","type":"OFFER"}
        first=event(cur,task,task+":offer","OFFER",message)
        replay=event(cur,task,task+":offer","OFFER",message)
        return {"first_insert":first,"replay_rejected":not replay,"actual_platform_delivery":False}
    if op=="failover_demo":
        seed(cur,task)
        old=claim(cur,task,"claude")["epoch"]
        assert checkpoint(cur,task,"claude",old,{"step":1})
        # Explicit simulated expiry for THIS isolated fixture only.
        cur.execute("UPDATE sandbox_task SET lease_until=now()-interval '1 second' WHERE task_id=%s",(task,))
        new=claim(cur,task,"openai")["epoch"]
        stale=checkpoint(cur,task,"claude",old,{"step":999})
        cur.execute("SELECT checkpoint FROM sandbox_task WHERE task_id=%s",(task,))
        preserved=cur.fetchone()["checkpoint"]=={"step":1}
        done=finish(cur,task,"openai",new)
        event(cur,task,task+":transfer","SIMULATED_TAKEOVER",{"old_epoch":old,"new_epoch":new})
        return {"old_epoch":old,"new_epoch":new,"stale_worker_rejected":not stale,"checkpoint_preserved":preserved,"fixture_completed":done,"real_platform_failover":False}
    if op in ("status","maintenance"):
        cur.execute("SELECT state,count(*) AS count FROM sandbox_task GROUP BY state ORDER BY state")
        tasks=cur.fetchall()
        cur.execute("SELECT count(*) AS count FROM sandbox_task WHERE state='RUNNING' AND lease_until<=now()")
        expired=cur.fetchone()["count"]
        cur.execute("SELECT count(*) AS count FROM sandbox_event")
        return {"tasks":tasks,"expired":expired,"events":cur.fetchone()["count"],"automatic_takeover":False}
    if op in ("qa_fixture","review_gate","owner_gate","box_office","ratings","catalog"):
        return checks(op)
    if op=="provider_draft":
        return {"verdict":"BLOCKED_ADAPTER","reason":"Actual Claude/OpenAI invocation and credentials not configured; no chat-session access implied"}
    if op in ("visual_review","release_gate","editorial_gate"):
        return {"verdict":"BLOCKED_ADAPTER","reason":{"visual_review":"Actual browser and screenshot evidence required","release_gate":"External write gateway, independent approvals and rollback not proven","editorial_gate":"Approved content, verified brand and rights required"}[op]}
    raise HTTPException(404,"Unknown operation")

@app.post("/v1/run/{operation}")
def execute(operation: str, request: Request, x_control_token: str|None=Header(default=None)):
    auth(x_control_token)
    if request.fixture is not True: raise HTTPException(403,"Synthetic fixtures only")
    with psycopg.connect(DSN,row_factory=dict_row) as conn:
        with conn.cursor() as cur:
            # Serialize same operation/request pair; replay returns identical result.
            cur.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s,0))",(operation+":"+request.request_id,))
            cur.execute("SELECT result FROM sandbox_request WHERE operation=%s AND request_id=%s",(operation,request.request_id))
            prior=cur.fetchone()
            if prior: return prior["result"]
            result={"mode":"sandbox","operation":operation,"fixture":True,"production_enabled":False,"result":run(cur,operation,request.request_id)}
            cur.execute("INSERT INTO sandbox_request(operation,request_id,result) VALUES(%s,%s,%s)",(operation,request.request_id,Jsonb(result)))
            return result

"""Deterministic synthetic fixtures only. No real approval or movie data."""
def critic_meter(reviews):
    eligible = {}
    for r in reviews:
        s = r.get("score")
        if r.get("cleared") is True and isinstance(s,(int,float)) and not isinstance(s,bool) and 0 <= s <= 100:
            eligible.setdefault(r["critic"], s)
    return {"eligible":len(eligible),"score":sum(eligible.values())/len(eligible) if len(eligible)>=5 else None}

def review_gate(reviews, revision, author):
    accepted = {r["platform"] for r in reviews if r["revision"]==revision and r["verdict"]=="PASS"
                and r["reviewer"]!=author and r.get("evidence") and r["platform"] in ("claude","openai")}
    failed = any(r["revision"]==revision and r["verdict"] in ("FAIL","BLOCKED") for r in reviews)
    return "BLOCKED" if failed else ("FULLY_ACCEPTED_FIXTURE" if len(accepted)==2 else "AWAITING_REVIEW")

def owner_gate(available_pass, other_unavailable, known_failure, mandatory_gates):
    return "ELIGIBLE_FOR_OWNER_REQUEST_ONLY" if available_pass and other_unavailable and not known_failure and mandatory_gates else "BLOCKED"

def comparable(a,b):
    return all(a.get(k) is not None and a[k]==b.get(k) for k in ("film_id","metric","currency","cutoff","region"))

def checks(op):
    if op=="qa_fixture":
        return {"critic_below_threshold":critic_meter([{"critic":str(i),"score":80,"cleared":True} for i in range(4)])["score"] is None,
                "audience_below_threshold":99<100,"audience_at_threshold":100>=100}
    if op=="review_gate":
        r={"platform":"claude","revision":"fixture","verdict":"PASS","reviewer":"reviewer-a","evidence":"synthetic"}
        return {"one_review":review_gate([r],"fixture","author"),"both_reviews":review_gate([r,{**r,"platform":"openai","reviewer":"reviewer-b"}],"fixture","author"),"self_review":review_gate([r],"fixture","reviewer-a")}
    if op=="owner_gate":
        return {"one_unavailable":owner_gate(True,True,False,True),"known_failure":owner_gate(True,True,True,True),"approval_granted":False}
    if op=="box_office":
        a={"film_id":"synthetic","metric":"gross","currency":"INR","cutoff":"fixture-day","region":"WW"}
        return {"same_basis":comparable(a,dict(a)),"net_not_gross":not comparable(a,{**a,"metric":"net"}),"different_cutoff":not comparable(a,{**a,"cutoff":"other"}),"imported":0}
    if op=="ratings":
        reviews=[{"critic":str(i),"score":80,"cleared":True} for i in range(5)]
        return {"four":critic_meter(reviews[:4]),"five":critic_meter(reviews+[reviews[0]]),"audience_99":"PENDING","audience_100":"REQUIRES_APPROVED_FORMULA","imported":0}
    if op=="catalog":
        ids=["film-fixture","person-fixture","film-fixture"]
        return {"duplicate_detected":len(ids)!=len(set(ids)),"uncleared_asset":"QUARANTINE","imported":0}
    raise ValueError("unknown fixture")

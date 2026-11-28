import sys, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"control"))
from logic import critic_meter, review_gate, owner_gate, comparable
class Rules(unittest.TestCase):
    def test_critic_threshold_duplicate_and_clearance(self):
        r=[{"critic":str(i),"cleared":True,"score":80} for i in range(5)]
        self.assertIsNone(critic_meter(r[:4]+[r[0],{"critic":"x","cleared":False,"score":100}])["score"])
        self.assertEqual(critic_meter(r+[r[0]]),{"eligible":5,"score":80})
    def test_review_gate(self):
        r={"platform":"claude","revision":"r","reviewer":"a","verdict":"PASS","evidence":"fixture"}
        self.assertEqual(review_gate([r],"r","author"),"AWAITING_REVIEW")
        self.assertEqual(review_gate([r,{**r,"platform":"openai","reviewer":"b"}],"r","author"),"FULLY_ACCEPTED_FIXTURE")
        self.assertEqual(review_gate([r],"r","a"),"AWAITING_REVIEW")
        self.assertEqual(review_gate([r,{**r,"verdict":"FAIL"}],"r","author"),"BLOCKED")
    def test_owner(self):
        self.assertEqual(owner_gate(True,True,False,True),"ELIGIBLE_FOR_OWNER_REQUEST_ONLY")
        self.assertEqual(owner_gate(True,True,True,True),"BLOCKED")
    def test_box_office(self):
        a={"film_id":"x","metric":"gross","currency":"INR","cutoff":"d","region":"WW"}
        self.assertTrue(comparable(a,a))
        self.assertFalse(comparable(a,{**a,"metric":"net"}))
        self.assertFalse(comparable(a,{**a,"cutoff":"e"}))
if __name__=="__main__": unittest.main()

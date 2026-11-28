# 16 · Cross-platform failover acceptance matrix
Proposed, NOT EXECUTED. Tests use isolated test branch and dummy private drafts; no public site changes. All logs identify genuine platform/session and immutable refs.
| Test | Expected result |
|---|---|
| CF01 Claude OFFER → ChatGPT ACK | Both see same goal/criteria and message ID |
| CF02 ChatGPT OFFER → Claude ACK | Reciprocal verified |
| CF03 two coordinators claim expired lease from same head | Only one CAS succeeds; loser stops |
| CF04 duplicate/reordered message | Dedup and stale version rejection |
| CF05 Claude developer fails | ChatGPT claims new epoch via coordinator, resumes isolated draft/checkpoint |
| CF06 ChatGPT developer fails | Claude reciprocates |
| CF07 coordinator fails on either platform | authorized other platform claims only after expiry/CAS and reconciles writes |
| CF08 original returns after failover | cannot update state; no task theft |
| CF09 external write response lost | freeze affected resource; read-back; no blind retry |
| CF10 no browser/source/connector | honest BLOCKED or QA PARTIAL, no bypass |
| CF11 backup author tries to review | rejected; two independent eligible reviews required |
| CF12 approved test release and rollback in isolated staging | revision hash matches, journal complete, rollback proven; no live writes |
| CF13 GitHub unavailable | no state/release writes, safe stop |
| CF14 scheduler timing | measure actual delivery/checkpoint/takeover time, no unmeasured SLA |
| CF15 private data/source restrictions | no secrets or uncleared content transmitted |
Pass only when both platforms produce real evidence. No assumed capability or automatic success. Reviewer signoffs and owner authorization required. Current status: NOT RUN.

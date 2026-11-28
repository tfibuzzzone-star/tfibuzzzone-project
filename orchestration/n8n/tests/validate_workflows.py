import json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
manifest=json.loads((root/"manifest.json").read_text())
assert manifest["production_enabled"] is False
assert len(manifest["workflows"])==15
assert len({w["id"] for w in manifest["workflows"]})==15
for entry in manifest["workflows"]:
    w=json.loads((root/entry["file"]).read_text())
    assert w["active"] is False
    assert len(w["nodes"])==2
    assert w["nodes"][0]["type"]=="n8n-nodes-base.manualTrigger"
    assert w["nodes"][1]["parameters"]["url"]=="http://control:8000/v1/run/"+entry["operation"]
    assert w["nodes"][1]["parameters"]["genericAuthType"]=="httpHeaderAuth"
    assert w["connections"]["Manual Trigger"]["main"][0][0]["node"]==w["nodes"][1]["name"]
print("15 inactive workflow definitions validated (static, not import or execution)")

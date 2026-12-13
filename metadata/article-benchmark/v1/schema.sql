PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS uiux_snapshot (
 snapshot_id TEXT PRIMARY KEY, imported_at TEXT NOT NULL, source_sha256 TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS uiux_parameter_master (
 snapshot_id TEXT NOT NULL REFERENCES uiux_snapshot(snapshot_id),
 parameter_id TEXT NOT NULL, category TEXT NOT NULL, parameter_name TEXT NOT NULL,
 acceptance_target TEXT NOT NULL, verification_method TEXT NOT NULL,
 PRIMARY KEY(snapshot_id, parameter_id)
);
CREATE TABLE IF NOT EXISTS uiux_source_master (
 snapshot_id TEXT NOT NULL REFERENCES uiux_snapshot(snapshot_id),
 source_id TEXT NOT NULL, source_name TEXT NOT NULL, sample_url TEXT, sample_limits TEXT NOT NULL,
 PRIMARY KEY(snapshot_id,source_id), UNIQUE(snapshot_id,source_name)
);
CREATE TABLE IF NOT EXISTS uiux_source_assessment (
 snapshot_id TEXT NOT NULL, parameter_id TEXT NOT NULL, source_id TEXT NOT NULL,
 observation TEXT NOT NULL, evidence_status TEXT NOT NULL CHECK(evidence_status IN ('unverified','observation_only')),
 rating REAL CHECK(rating BETWEEN 0 AND 10), evidence_url TEXT,
 PRIMARY KEY(snapshot_id,parameter_id,source_id),
 FOREIGN KEY(snapshot_id,parameter_id) REFERENCES uiux_parameter_master(snapshot_id,parameter_id),
 FOREIGN KEY(snapshot_id,source_id) REFERENCES uiux_source_master(snapshot_id,source_id)
);
CREATE TABLE IF NOT EXISTS uiux_design_decision (
 snapshot_id TEXT NOT NULL, parameter_id TEXT NOT NULL,
 selected_source_id TEXT, selected_reference TEXT NOT NULL, provisional_rating REAL CHECK(provisional_rating BETWEEN 0 AND 10),
 selection_status TEXT NOT NULL, selection_basis TEXT NOT NULL, selection_reason TEXT NOT NULL,
 improvement_required TEXT NOT NULL, evidence_url TEXT, evidence_limits TEXT NOT NULL,
 target_rating INTEGER NOT NULL DEFAULT 10 CHECK(target_rating=10),
 PRIMARY KEY(snapshot_id,parameter_id),
 FOREIGN KEY(snapshot_id,parameter_id) REFERENCES uiux_parameter_master(snapshot_id,parameter_id),
 FOREIGN KEY(snapshot_id,selected_source_id) REFERENCES uiux_source_master(snapshot_id,source_id)
);
CREATE TABLE IF NOT EXISTS uiux_implementation_status (
 snapshot_id TEXT NOT NULL, parameter_id TEXT NOT NULL, baseline_status TEXT NOT NULL, baseline_finding TEXT NOT NULL,
 implementation_status TEXT NOT NULL, draft_configured INTEGER NOT NULL CHECK(draft_configured IN (0,1)),
 implementation_evidence TEXT NOT NULL, testing_status TEXT NOT NULL,
 independent_rating REAL CHECK(independent_rating BETWEEN 0 AND 10), final_acceptance TEXT NOT NULL,
 remarks TEXT NOT NULL, last_updated TEXT NOT NULL,
 PRIMARY KEY(snapshot_id,parameter_id),
 FOREIGN KEY(snapshot_id,parameter_id) REFERENCES uiux_parameter_master(snapshot_id,parameter_id),
 CHECK(final_acceptance != 'Accepted' OR (independent_rating IS NOT NULL AND independent_rating=10 AND draft_configured=1))
);
CREATE TABLE IF NOT EXISTS uiux_qa_results (
 qa_id INTEGER PRIMARY KEY, snapshot_id TEXT NOT NULL, parameter_id TEXT NOT NULL, revision TEXT NOT NULL,
 test_kind TEXT NOT NULL, result TEXT NOT NULL CHECK(result IN ('passed','failed','blocked','pending')),
 reviewer TEXT, independent INTEGER NOT NULL CHECK(independent IN (0,1)), rating REAL CHECK(rating BETWEEN 0 AND 10),
 evidence_url TEXT, remarks TEXT NOT NULL, recorded_at TEXT NOT NULL,
 FOREIGN KEY(snapshot_id,parameter_id) REFERENCES uiux_parameter_master(snapshot_id,parameter_id),
 CHECK(independent=0 OR reviewer IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS uiux_research_evidence (
 snapshot_id TEXT NOT NULL REFERENCES uiux_snapshot(snapshot_id), evidence_index INTEGER NOT NULL,
 reference_name TEXT NOT NULL, evidence_limits TEXT NOT NULL, url TEXT,
 PRIMARY KEY(snapshot_id,evidence_index)
);
CREATE VIEW IF NOT EXISTS uiux_parameter_tracker AS
 SELECT p.snapshot_id,p.parameter_id,p.category,p.parameter_name,
 d.selected_reference,d.provisional_rating,d.selection_reason,d.improvement_required,d.target_rating,d.selection_status,d.evidence_url,
 i.implementation_status,i.draft_configured,i.implementation_evidence,i.testing_status,i.independent_rating,i.final_acceptance,i.remarks,i.last_updated
 FROM uiux_parameter_master p JOIN uiux_design_decision d USING(snapshot_id,parameter_id)
 JOIN uiux_implementation_status i USING(snapshot_id,parameter_id);

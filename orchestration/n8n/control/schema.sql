CREATE TABLE IF NOT EXISTS sandbox_task (
 task_id text PRIMARY KEY CHECK (task_id LIKE 'demo-%'),
 owner text CHECK (owner IN ('claude','openai')),
 epoch bigint NOT NULL DEFAULT 0 CHECK(epoch >= 0),
 state text NOT NULL DEFAULT 'READY' CHECK(state IN ('READY','RUNNING','DONE')),
 lease_until timestamptz,
 checkpoint jsonb NOT NULL DEFAULT '{}'::jsonb,
 CHECK ((state='RUNNING') = (owner IS NOT NULL AND lease_until IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS sandbox_event (
 event_id text PRIMARY KEY, task_id text NOT NULL REFERENCES sandbox_task(task_id),
 kind text NOT NULL, payload jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sandbox_request (
 operation text NOT NULL, request_id text NOT NULL, result jsonb NOT NULL,
 PRIMARY KEY(operation,request_id)
);

#!/bin/sh
set -eu

# Seed once. Subsequent starts preserve operator edits and pause decisions.
marker=/home/node/.n8n/tfibz-monitor-initialized
if [ ! -f "$marker" ]; then
    n8n import:workflow --input=/release/workflows/wordpress-monitor.json
    n8n publish:workflow --id=TFBZWPMonitor001
    touch "$marker"
fi

exec n8n start

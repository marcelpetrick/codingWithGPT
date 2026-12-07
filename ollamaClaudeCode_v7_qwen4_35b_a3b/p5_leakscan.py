#!/usr/bin/env python3
"""p5_leakscan.py -- P5 check (finding 7): count thinking blocks that hold raw tool-call markup.

Usage: python3 p5_leakscan.py ../ollamaClaudeCode_v4_tielCoder/results/cc/*-q4w1204-r*.jsonl
"""
import json,sys,re
pat=re.compile(r"<tool_call>|<function=|</function>")
for f in sys.argv[1:]:
    leaks=0; think=0; calls=0
    for l in open(f):
        try: d=json.loads(l)
        except ValueError: continue
        if d.get("type")!="assistant": continue
        for c in d["message"]["content"]:
            if c.get("type")=="thinking":
                think+=1; leaks+=bool(pat.search(c.get("thinking","")))
            elif c.get("type")=="tool_use": calls+=1
    print("%-75s think_blocks=%3d tool_calls=%3d leaked=%d"%(f[:75],think,calls,leaks))

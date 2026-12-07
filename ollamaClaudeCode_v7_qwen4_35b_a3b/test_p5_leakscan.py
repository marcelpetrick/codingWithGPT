import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def ev(*content):
    return json.dumps({"type": "assistant", "message": {"content": list(content)}})


def test_leakscan_counts_tool_markup_in_thinking(tmp_path):
    """Finding 7: a tool call written inside the thinking block must be counted; a clean run must not."""
    leak = tmp_path / "leak.jsonl"
    leak.write_text("\n".join([
        "not json",
        json.dumps({"type": "user"}),
        ev({"type": "thinking", "thinking": "plan"}, {"type": "tool_use", "name": "Read", "input": {}}),
        ev({"type": "thinking", "thinking": "edit now <tool_call> <function=Edit> </function>"}),
    ]) + "\n")
    clean = tmp_path / "clean.jsonl"
    clean.write_text(ev({"type": "thinking", "thinking": "fine"}, {"type": "text", "text": "done"}) + "\n")
    out = subprocess.run([sys.executable, str(HERE / "p5_leakscan.py"), str(leak), str(clean)],
                         capture_output=True, text=True, check=True).stdout.splitlines()
    assert "think_blocks=  2 tool_calls=  1 leaked=1" in out[0]
    assert "think_blocks=  1 tool_calls=  0 leaked=0" in out[1]

import speed_screen as s


def test_filler_unique_and_long():
    a, b = s.filler(9000, "x1"), s.filler(9000, "x2")
    assert a != b and a.startswith("Request id x1.") and len(a.split()) >= 9000


def test_resident_needs_full_gpu_and_window():
    m = {"name": "t", "size": 10, "size_vram": 10, "context_length": s.CTX}
    assert s.resident({"models": [m]}, "t")
    assert not s.resident({"models": [dict(m, size_vram=9)]}, "t")
    assert not s.resident({"models": [dict(m, context_length=131072)]}, "t")
    assert not s.resident({"models": []}, "t")


def test_decide_rule():
    assert s.decide([100, 102, 101], [115, 118, 116])
    assert not s.decide([100, 102, 101], [109, 120, 111])      # median gain < 10%
    assert not s.decide([100, 130, 101], [115, 118, 116])      # ranges overlap
    assert not s.decide([], [1])

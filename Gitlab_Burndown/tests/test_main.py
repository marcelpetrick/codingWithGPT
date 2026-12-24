import unittest
from datetime import date
from types import SimpleNamespace

import main


class Listing:
    def __init__(self, items):
        self.items = items

    def list(self, **kwargs):
        return iter(self.items)


def note(day, body):
    return SimpleNamespace(body=body, created_at=f"2026-01-{day:02d}T10:00:00Z", system=True)


def state(day, value):
    return SimpleNamespace(state=value, created_at=f"2026-01-{day:02d}T12:00:00Z")


def totals(notes=(), states=(), estimate_h=0, spent_h=0, closed_at=None):
    """Return (remaining, estimate, spent) hours for 2026-01-01 to 2026-01-04."""
    issue = SimpleNamespace(
        iid=1,
        created_at="2026-01-01T08:00:00Z",
        closed_at=closed_at,
        attributes={"time_stats": {"time_estimate": estimate_h * 3600, "total_time_spent": spent_h * 3600}},
        notes=Listing(notes),
        resource_state_events=Listing(states),
    )
    timeline = main.collect_issue_timeline(None, issue)
    return main.compute_daily_burndown_and_totals([timeline], date(2026, 1, 1), date(2026, 1, 4))[1:]


class DurationTests(unittest.TestCase):
    def test_gitlab_units(self):
        for text, hours in (("1d", 8), ("1w", 40), ("1mo", 160), ("1w 2d 3h 30m", 59.5)):
            self.assertEqual(hours * 3600, main.parse_duration_to_seconds(text), text)
        self.assertIsNone(main.parse_duration_to_seconds("nothing"))


class TimelineTests(unittest.TestCase):
    def test_notes_are_not_added_to_the_current_total(self):
        remaining, estimate, spent = totals(
            notes=[
                note(1, "changed time estimate to 1d"),
                note(2, "added 2h of time spent"),
                note(3, "added 3h of time spent at 2026-01-03"),
            ],
            estimate_h=8,
            spent_h=5,
        )
        self.assertEqual([8, 8, 8, 8], estimate)
        self.assertEqual([0, 2, 5, 5], spent)
        self.assertEqual([8, 6, 3, 3], remaining)

    def test_current_totals_are_used_without_notes(self):
        remaining, estimate, spent = totals(estimate_h=8, spent_h=5)
        self.assertEqual(([3] * 4, [8] * 4, [5] * 4), (remaining, estimate, spent))

    def test_note_texts_that_name_the_old_value(self):
        _, estimate, spent = totals(
            notes=[
                note(1, "added time estimate of 1h"),
                note(2, "changed time estimate to 4h from 1h"),
                note(2, "added 2h of time spent"),
                note(3, "deleted 2h of spent time from 2026-01-02"),
                note(4, "removed time estimate of 4h"),
            ],
        )
        self.assertEqual([1, 4, 4, 0], estimate)
        self.assertEqual([0, 2, 0, 0], spent)

    def test_reopened_issue_has_remaining_time_again(self):
        remaining = totals(states=[state(2, "closed"), state(3, "reopened")], estimate_h=8)[0]
        self.assertEqual([8, 0, 8, 8], remaining)

    def test_closed_at_is_used_without_state_events(self):
        remaining = totals(estimate_h=8, closed_at="2026-01-03T09:00:00Z")[0]
        self.assertEqual([8, 8, 0, 0], remaining)


if __name__ == "__main__":
    unittest.main()

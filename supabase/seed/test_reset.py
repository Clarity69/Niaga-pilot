import json
import unittest
from datetime import datetime

import httpx

import generate

NOW = datetime(2026, 12, 28, 12, 0, tzinfo=generate.TZ)


def fake_supabase(active_runs):
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        path = request.url.path
        if path == "/rest/v1/agent_runs":
            return httpx.Response(200, json=active_runs)
        if path == "/auth/v1/admin/users" and request.method == "GET":
            return httpx.Response(200, json={"users": [{"id": "u1", "email": generate.DEMO_OWNER["email"]},
                                                       {"id": "u2", "email": generate.DEMO_STAFF["email"]}]})
        if path == "/storage/v1/object/list/reports":
            return httpx.Response(200, json=[{"id": "f1", "name": "lama.pdf"}])
        return httpx.Response(200, json={})

    return httpx.Client(base_url="https://contoh.supabase.co", transport=httpx.MockTransport(handler)), seen


class DemoReset(unittest.TestCase):
    def test_skips_without_writing_when_a_run_was_updated_recently(self):
        client, seen = fake_supabase([{"id": "run-1"}])
        generate.push(generate.simulate, client=client, skip_if_active=True, now=NOW)
        self.assertEqual([r.method for r in seen], ["GET"])

    def test_activity_query_covers_demo_business_open_statuses_and_30_minutes(self):
        client, seen = fake_supabase([])
        self.assertFalse(generate.has_recent_activity(client, NOW))
        q = seen[0].url.params
        self.assertEqual(q["business_id"], f"eq.{generate.DEMO_BUSINESS_ID}")
        self.assertEqual(q["status"], "in.(planning,running,awaiting_approval)")
        self.assertEqual(q["updated_at"], "gte.2026-12-28T11:30:00+08:00")

    def test_reset_only_touches_the_demo_business(self):
        client, seen = fake_supabase([])
        generate.push(generate.simulate, client=client, skip_if_active=True, now=NOW)
        demo = generate.DEMO_BUSINESS_ID
        deletes = [r for r in seen if r.method == "DELETE"]
        self.assertEqual(len(deletes), 2)
        for r in deletes:
            if r.url.path == "/rest/v1/businesses":
                self.assertEqual(r.url.params["id"], f"eq.{demo}")
            else:
                self.assertTrue(all(p.startswith(f"{demo}/") for p in json.loads(r.content)["prefixes"]))
        for r in seen:
            if r.method == "POST" and r.url.path.startswith("/rest/v1/"):
                rows = json.loads(r.content)
                key = "id" if r.url.path.endswith("/businesses") else "business_id"
                self.assertTrue(all(row[key] == demo for row in rows), r.url.path)


if __name__ == "__main__":
    unittest.main()

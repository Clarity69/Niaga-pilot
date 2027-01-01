import json
import unittest
from datetime import datetime

import generate
import httpx

NOW = datetime(2026, 12, 28, 12, 0, tzinfo=generate.TZ)
DEMO = generate.BUSINESS_ID


def fake_supabase(busy_table=None, status=200):
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        path = request.url.path
        if path in ("/rest/v1/agent_runs", "/rest/v1/audit_logs"):
            return httpx.Response(status, json=[{"id": "x"}] if path.endswith(str(busy_table)) else [])
        if path == "/rest/v1/businesses" and request.method == "GET":
            return httpx.Response(200, json=[{"name": "Demo"}])
        if path == "/auth/v1/admin/users":
            users = [{"id": f"u{i}", "email": a[0]} for i, a in enumerate(generate.ACCOUNTS.values())]
            return httpx.Response(200, json={"users": users})
        if path == "/storage/v1/object/list/reports":
            return httpx.Response(200, json=[{"id": "f1", "name": "lama.pdf"}])
        return httpx.Response(200, json={})

    client = httpx.Client(base_url="https://contoh.supabase.co", transport=httpx.MockTransport(handler))
    return (client, "sandi-untuk-tes"), seen


class DemoReset(unittest.TestCase):
    def test_skips_without_writing_when_demo_is_in_use(self):
        for table in ("agent_runs", "audit_logs"):
            connection, seen = fake_supabase(table)
            generate.push(True, skip_if_active=True, connection=connection, now=NOW)
            self.assertEqual({r.method for r in seen}, {"GET"}, table)

    def test_stops_when_activity_cannot_be_checked(self):
        connection, seen = fake_supabase(status=500)
        with self.assertRaises(SystemExit):
            generate.push(True, skip_if_active=True, connection=connection, now=NOW)
        self.assertEqual(len(seen), 1)

    def test_activity_query_covers_demo_business_and_30_minutes(self):
        (client, _), seen = fake_supabase()
        self.assertFalse(generate.has_recent_activity(client, NOW))
        runs, logs = (r.url.params for r in seen)
        self.assertEqual(runs["status"], "in.(planning,running,awaiting_approval)")
        self.assertEqual(runs["updated_at"], "gte.2026-12-28T11:30:00+08:00")
        self.assertEqual(logs["created_at"], "gte.2026-12-28T11:30:00+08:00")
        self.assertEqual({runs["business_id"], logs["business_id"]}, {f"eq.{DEMO}"})

    def test_reset_only_touches_the_demo_business(self):
        connection, seen = fake_supabase()
        generate.push(True, skip_if_active=True, connection=connection, now=NOW)
        for r in seen:
            path = r.url.path
            if r.method == "DELETE" and path.startswith("/rest/v1/"):
                column = "id" if path.endswith("/businesses") else "business_id"
                self.assertEqual(r.url.params[column], f"eq.{DEMO}", path)
            elif r.method == "DELETE":
                self.assertTrue(all(p.startswith(f"{DEMO}/") for p in json.loads(r.content)["prefixes"]))
            elif r.method == "POST" and path.startswith("/rest/v1/"):
                column = "id" if path.endswith("/businesses") else "business_id"
                self.assertTrue(all(row[column] == DEMO for row in json.loads(r.content)), path)


if __name__ == "__main__":
    unittest.main()

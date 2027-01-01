"""Postgres sementara untuk menguji migrasi tanpa menyentuh Supabase.

Butuh binari PostgreSQL (initdb, pg_ctl, psql). Skema bawaan Supabase yang dirujuk
migrasi (auth, storage, role, publikasi realtime) dibuat tiruannya secukupnya.
"""

import glob
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

MIGRATIONS = Path(__file__).resolve().parents[1] / "migrations"

STUBS = """
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql as 'select null::uuid';
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean,
  file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid, bucket_id text, name text);
create function storage.foldername(text) returns text[] language sql as 'select string_to_array($1, ''/'')';
create publication supabase_realtime;
grant usage on schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
"""


def _bin(name: str) -> str:
    found = shutil.which(name) or next(iter(sorted(glob.glob(f"/usr/lib/postgresql/*/bin/{name}"), reverse=True)), None)
    if not found:
        raise RuntimeError(f"Binari PostgreSQL '{name}' tidak ditemukan.")
    return found


class TempPostgres:
    def __init__(self) -> None:
        self.dir = tempfile.mkdtemp(prefix="np-pg-")
        self.data = os.path.join(self.dir, "data")
        subprocess.run([_bin("initdb"), "-D", self.data, "-U", "postgres", "--auth=trust", "-E", "UTF8"],
                       check=True, capture_output=True)
        # Hanya socket Unix di folder sementara: tidak membuka port jaringan
        subprocess.run([_bin("pg_ctl"), "-D", self.data, "-w", "-l", os.path.join(self.dir, "log"),
                        "-o", f"-k {self.dir} -h ''", "start"], check=True, capture_output=True)
        self.sql(STUBS)
        for migration in sorted(MIGRATIONS.glob("*.sql")):
            self.sql(migration.read_text())

    def run(self, query: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            [_bin("psql"), "-h", self.dir, "-U", "postgres", "-X", "-qtA", "-v", "ON_ERROR_STOP=1", "-f", "-"],
            input=query, capture_output=True, text=True,
        )

    def sql(self, query: str) -> str:
        res = self.run(query)
        if res.returncode:
            raise RuntimeError(res.stderr)
        return res.stdout.strip()

    def stop(self) -> None:
        subprocess.run([_bin("pg_ctl"), "-D", self.data, "-m", "immediate", "stop"], capture_output=True)
        shutil.rmtree(self.dir, ignore_errors=True)

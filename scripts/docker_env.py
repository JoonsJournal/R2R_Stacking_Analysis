"""Prepare the test SQL Server (git-ignored, never printed):
  docker/.env        random SA password and the r2r_reader password (least-privilege login)
  docker/tls/        self-signed certificate (CN=localhost) + key and mssql.conf forcing encryption,
                     so the drivers are tested against a server that requires TLS (like a strict
                     company server). Clients verify it with docker/tls/mssql.pem as CA file.

Usage: python scripts/docker_env.py   (make db-env) — keeps existing files.
"""

from __future__ import annotations

import secrets
import string
import subprocess
from pathlib import Path

ENV = Path(__file__).resolve().parents[1] / "docker" / ".env"
TLS = ENV.parent / "tls"
CONF = """[network]\ntlscert = /var/opt/mssql/tls/mssql.pem\ntlskey = /var/opt/mssql/tls/mssql.key\ntlsprotocols = 1.2\nforceencryption = 1\n"""


def tls() -> None:
    if (TLS / "mssql.pem").exists():
        return
    TLS.mkdir(parents=True, exist_ok=True)
    subprocess.run(["openssl", "req", "-x509", "-nodes", "-newkey", "rsa:2048", "-days", "3650",
                    "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost,IP:127.0.0.1",
                    "-keyout", str(TLS / "mssql.key"), "-out", str(TLS / "mssql.pem")],
                   check=True, capture_output=True)
    (TLS / "mssql.key").chmod(0o644)  # read by the container user mssql (uid 10001)
    (TLS / "mssql.conf").write_text(CONF, encoding="utf-8")
    print(f"{TLS} 생성 (자체 서명 인증서, 암호화 강제)")


def _password() -> str:
    alphabet = string.ascii_letters + string.digits
    # SQL Server policy: 8+ chars from 3 of 4 classes (upper, lower, digit, symbol)
    return "Aa1!" + "".join(secrets.choice(alphabet) for _ in range(20))


def main() -> None:
    tls()
    have = ENV.read_text(encoding="utf-8") if ENV.exists() else ""
    add = []
    if "MSSQL_SA_PASSWORD=" not in have:
        add.append(f"MSSQL_SA_PASSWORD={_password()}")
    if "R2R_READER_PASSWORD=" not in have:  # least-privilege login r2r_reader (SELECT on log.BarsData only)
        add.append(f"R2R_READER_PASSWORD={_password()}")
    if not add:
        print(f"{ENV} 이미 있음 — 그대로 둡니다")
        return
    ENV.write_text(have + "".join(a + "\n" for a in add), encoding="utf-8")
    ENV.chmod(0o600)
    print(f"{ENV} {'갱신' if have else '생성'} (비밀번호는 파일에만 있음)")


if __name__ == "__main__":
    main()

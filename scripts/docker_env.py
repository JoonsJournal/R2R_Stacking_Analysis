"""Prepare the test SQL Server (git-ignored, never printed):
  docker/.env        random SA password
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


def main() -> None:
    tls()
    if ENV.exists():
        print(f"{ENV} 이미 있음 — 그대로 둡니다")
        return
    alphabet = string.ascii_letters + string.digits
    # SQL Server policy: 8+ chars from 3 of 4 classes (upper, lower, digit, symbol)
    pw = "Aa1!" + "".join(secrets.choice(alphabet) for _ in range(20))
    ENV.write_text(f"MSSQL_SA_PASSWORD={pw}\n", encoding="utf-8")
    ENV.chmod(0o600)
    print(f"{ENV} 생성 (SA 비밀번호는 파일에만 있음)")


if __name__ == "__main__":
    main()

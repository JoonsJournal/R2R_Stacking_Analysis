"""Write docker/.env with a random SA password for the test SQL Server (git-ignored; never printed).

Usage: python scripts/docker_env.py   (make db-env) — keeps an existing file.
"""

from __future__ import annotations

import secrets
import string
from pathlib import Path

ENV = Path(__file__).resolve().parents[1] / "docker" / ".env"


def main() -> None:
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

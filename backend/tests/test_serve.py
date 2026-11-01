"""app.serve: arguments / environment, busy-port message, IP listing."""

import socket

from app import serve


def test_args_and_env(monkeypatch):
    monkeypatch.setenv("R2R_HOST", "0.0.0.0")
    monkeypatch.setenv("R2R_PORT", "8123")
    a = serve.parse([])
    assert (a.host, a.port) == ("0.0.0.0", 8123)
    a = serve.parse(["--host", "127.0.0.1", "--port", "9000"])
    assert (a.host, a.port) == ("127.0.0.1", 9000)


def test_busy_port_gives_a_clear_message(capsys):
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        s.listen()
        port = s.getsockname()[1]
        assert serve.main(["--host", "127.0.0.1", "--port", str(port)]) == 2
    err = capsys.readouterr().err
    assert f"포트 {port} 를 이미 다른 프로그램이 쓰고 있습니다" in err


def test_local_ips_are_ipv4_non_loopback():
    for ip in serve.local_ips():
        assert socket.inet_aton(ip) and not ip.startswith("127.")


def test_port_served_on_all_interfaces_is_busy_for_localhost_too(capsys):
    with socket.socket() as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        s.bind(("0.0.0.0", 0))
        s.listen()
        port = s.getsockname()[1]
        assert serve.main(["--port", str(port)]) == 2  # default host 127.0.0.1
    assert "이미 다른 프로그램이 쓰고 있습니다" in capsys.readouterr().err

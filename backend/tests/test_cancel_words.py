"""FEEDBACK_1127 F10 (가) · (나) · F11 (다): a cancel asked while the data set is written is refused and said so (rc2
ignored it without a word — the screen said 취소 중… until the end), and the 취소 중 line names the stage's own work
("DB 조회를 멈추는 중" only while the DB is asked — rc2 said it in the duplicate check)."""

from app.jobs import Job, JobManager


def _job(stage: str, saving: bool = False) -> Job:
    j = Job(id=f"cw-{stage}", uploads=[], source="db", db={"site": "x"})
    j.status, j.stage, j.saving = "running", stage, saving
    return j


def test_a_cancel_while_saving_is_refused_and_said():
    m, j = JobManager(), _job("save", saving=True)
    assert m.cancel(j) == "saving" and m.cancel(j) == "saving"
    assert j.status == "running" and not j.token()
    s = j.snapshot()
    assert s["not_cancellable"] == "saving"
    assert sum("저장 중이라 취소할 수 없음" in x["msg"] for x in s["logs"]) == 1  # (said once, not per click)


def test_a_cancel_before_saving_goes_on():
    m, j = JobManager(), _job("compute")
    assert m.cancel(j) is None and j.status == "cancelling" and j.token()
    assert j.snapshot()["not_cancellable"] is None


def test_the_cancel_line_names_the_stage():
    want = {"dedup": "중복 검사를 멈추는 중", "group": "설비·제품 모델 단위 계산을 멈추는 중", "save": "저장을 마치는 중",
            "prepare": "화면 준비를 멈추는 중", "normalize": "정규화를 멈추는 중", "compute": "분석을 bar 단위로 멈추는 중"}
    for st, w in want.items():
        assert _job(st).waiting_for() == w, st
    assert "DB" not in "".join(_job(st).waiting_for() for st in want)

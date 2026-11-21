"""P9 — the hypotheses (docs/RC6_DESIGN_ROLL_TREND.md 7.1 · 7.2 · 7.3) and their scores (4.9): a hypothesis is a
candidate when one of its related cases was found (and shown); each piece of evidence that supports it +1 (several
rolls +2), that opposes it −2 — one per bundle (the strongest), so the same fact measured twice counts once
(RC6_CAUSE_ANALYSIS.md 5.2). The rules read the facts of evidence.collect; a fact not known adds nothing. Names come
from the dictionary (labels_ui.json hyp_*); the texts here are the rules' own reasons."""
from __future__ import annotations

from ..causeanalysis.prob import clip

# the facts' bundles (CAUSE 5.2) — at most one point source per bundle
BUNDLE = {"height": "높이·시간", "time": "높이·시간", "bar_flat": "높이·시간", "flow": "높이·시간", "roll_trend": "높이·시간",
          "common": "여러 롤", "differs": "여러 롤", "iso": "가로·세로", "pull": "가로·세로", "md_only": "가로·세로",
          "stop_match": "다시 시작", "no_stop": "다시 시작", "period_roller": "주기", "meander": "주기",
          "one_cam": "카메라", "four_cam_jitter": "카메라", "corner": "카메라", "jitter_grows": "카메라",
          "same_layer": "사건의 층", "parity_only": "홀짝", "parity": "홀짝", "index_agrees": "다른 화면과 맞음", "early": "자리 잡는 단위"}
SAY = {"height": "높이를 따라감", "time": "시간을 따라감", "bar_flat": "bar 안은 경향 없음", "flow": "흐름이 bar 를 넘어 이어짐", "roll_trend": "롤을 따라 한 방향",
       "common": "모든 롤에서 같음", "differs": "롤마다 다름", "iso": "Δx · Δy 같은 부호(고른 팽창)", "pull": "Δx · Δy 반대 부호(당겨짐)", "md_only": "MD 에만",
       "stop_match": "정지 기록과 맞음", "no_stop": "정지 기록 없음", "period_roller": "주기가 롤러 둘레와 맞음", "meander": "사행이 함께 있음",
       "one_cam": "한 카메라만", "four_cam_jitter": "네 대가 함께 흔들림", "corner": "한 모서리에만", "jitter_grows": "흔들림이 커짐",
       "same_layer": "같은 층 번호에서 되풀이", "parity_only": "홀짝 차만 변함", "parity": "홀짝 차가 변함", "index_agrees": "형상 지수가 같은 방향",
       "early": "롤 초반의 자리 잡기"}
SAY_AGAINST = {"early": "변화가 롤 초반에서 멈춤 — 롤 전체에서 변해야 함", "md_only": "MD 에만 변함 — 당김이면 CD 가 반대로 변해야 함",
               "height": "높이를 따라감 — 이 요인이면 시간(다음 bar 로 이어짐)을 따라가야 함", "time": "시간을 따라감 — 이 요인이면 높이(bar 마다 처음으로)를 따라가야 함",
               "pull": "Δx · Δy 반대 부호(당겨짐) — 고른 신축이면 같은 부호", "iso": "Δx · Δy 같은 부호 — 당김이면 반대 부호",
               "stop_match": "정지 기록과 맞음 — 시트 쪽이면 정지와 무관해야 함", "no_stop": "정지 기록 없음 — 이 요인이면 정지와 맞아야 함",
               "one_cam": "한 카메라만 — 이 요인이면 네 대가 함께", "four_cam_jitter": "네 대가 함께 흔들림 — 이 요인이면 한 카메라만",
               "flow": "흐름이 bar 를 넘어 이어짐 — 이 요인이면 bar 안은 그대로"}  # (an oppose reason in the design's 7.6 wording: what was seen — what this factor would show)  # (an oppose reason worded as the design's 7.6 example)

# id: (side, related cases, support facts, oppose facts, what to check) — side: roll · equip · camera (M: shown on the equipment side with "카메라")
H: dict[str, tuple[str, set[str], list[str], list[str], str]] = {
    "R1": ("roll", {"A1", "A2", "C2"}, ["height", "differs"], ["common"], "시트 두께 분포"),
    "R2": ("roll", {"A3", "A4", "A5", "B4"}, ["iso"], ["pull"], "보관 조건, 롤의 나이"),
    "R3": ("roll", {"A6", "A3", "B4"}, ["pull"], ["md_only"], "장력 설정이 다른 롤과 비교"),
    "R4": ("roll", {"A8", "A9", "A11", "B7", "B3"}, ["meander", "differs"], ["common"], "시트를 펴 놓고 휨 확인"),
    "R5": ("roll", {"B3", "B7", "B8"}, ["differs"], ["common"], "롤 단면"),
    "R6": ("roll", {"B2", "B4", "B9", "B1"}, ["time"], ["height"], "인쇄 공정의 피치 기록 · 앞 공정(인쇄와 그 밖의 롤투롤)에서 롤을 감을 때 안쪽 · 바깥쪽의 장력 차"),  # (RC7 6-5: words only)
    "R7": ("roll", {"A7", "A8", "B7"}, ["differs"], ["common"], "패턴 직각도 측정"),
    "R8": ("roll", {"C3", "C6", "A10"}, ["no_stop"], ["stop_match"], "그 bar 의 외관"),
    "R9": ("roll", {"B5", "C5", "C3"}, ["no_stop"], ["stop_match"], "이음 위치 기록"),
    "R10": ("roll", {"A10", "D6", "D5"}, ["one_cam"], ["common"], "마크 확대 사진 (패턴이 흐림 — 일부 롤에서만 흔들림)"),  # (RC7 6-3: words)
    "R11": ("roll", {"C2", "B8", "A16"}, ["roll_trend"], [], "롤 바깥쪽과 안쪽의 시트 비교 · 앞 공정(인쇄와 그 밖의 롤투롤)에서 감을 때 롤 안쪽 · 바깥쪽의 장력과 내부 응력이 다름"),  # (RC7 6-5: words only)
    "R12": ("roll", {"A15", "B10"}, ["parity_only"], [], "인쇄 정합 기록"),
    "R13": ("roll", {"B12", "C8"}, ["differs"], ["stop_match"], "롤의 보관 기간과 조건"),
    "E1": ("equip", {"A1", "A2", "A7"}, ["height", "common"], ["differs"], "상하 축 직각도"),
    "E2": ("equip", {"A1", "A2", "A17"}, ["common"], ["differs"], "정렬 보정 설정, 이송량"),
    "E3": ("equip", {"A7"}, ["common"], [], "회전 보정 기록"),
    "E4": ("equip", {"A5", "A3", "A4", "A8", "A9", "A11", "A12"}, ["iso", "common"], ["time"], "가압판 평행도, 온도 분포"),
    "E5": ("equip", {"A6", "B4", "B8", "B9"}, ["pull"], ["differs", "early"], "장력 기록"),
    "E6": ("equip", {"B3", "B7", "A8"}, ["common", "period_roller"], ["differs"], "가이드 롤 평행도, 센서"),
    "E7": ("equip", {"B9"}, ["period_roller", "common"], ["differs"], "롤러 둘레와 주기 비교"),
    "E8": ("equip", {"B2", "B6", "B11", "A12"}, ["stop_match"], [], "가동 시작 뒤 경과 시간과 비교"),
    "E9": ("equip", {"A16", "B8", "A10", "A7"}, ["four_cam_jitter", "jitter_grows"], ["one_cam"], "흡착 압력, 패드 상태"),
    "E10": ("equip", {"A13", "A14"}, ["same_layer", "common"], [], "그 층에서의 동작"),
    "E11": ("equip", {"C2", "B8"}, [], [], "교체 기록"),
    "E12": ("equip", {"B5", "B6", "C3", "C5"}, ["stop_match"], ["no_stop"], "정지 사유"),
    "E13": ("equip", {"B1", "C6"}, ["bar_flat"], ["flow"], "원점 복귀 방식, 받침·지그의 수"),
    "E14": ("equip", {"B12", "B6", "C8"}, ["common", "stop_match"], ["differs"], "롤 교체 뒤의 예열·장력 안정 절차"),
    "E15": ("equip", {"A19", "A12", "C8"}, ["corner"], ["four_cam_jitter"], "받침 상태, 첫 층을 고정하는 방법"),
    "E16": ("equip", {"A18", "A13", "C8"}, ["same_layer", "common"], [], "그 높이에서의 가압·테이블 동작"),
    "M1": ("camera", {"D1", "D2"}, ["common"], ["differs"], "카메라 설치 방향, 축 설정"),
    "M2": ("camera", {"D3"}, ["common"], [], "배율 교정 값"),
    "M3": ("camera", {"D4"}, ["common"], [], "배선·설정 대조"),
    "M4": ("camera", {"B11", "A10"}, ["common", "stop_match"], [], "지지대 고정 상태"),
    "M5": ("camera", {"A10", "A16"}, ["height", "common"], [], "초점, 작업 거리"),
    "M6": ("camera", {"D5", "D6"}, ["one_cam", "common"], ["four_cam_jitter"], "조명, 렌즈 오염, 인식 설정, 카메라 고정(헐거움 — 같은 설비의 모든 롤에서 흔들림)"),  # (RC7 6-3: words)
    "M7": ("camera", {"B5"}, ["common"], [], "유지보수 날짜"),
}


def score(facts: dict[str, bool], found: set[str], level: int) -> list[dict]:
    """→ the candidates: {id, side, cases (found ∩ related), score, bundles {bundle: points}, support [...], oppose [...], check}."""
    out = []
    for hid, (side, rel, sup, opp, check) in H.items():
        cases = sorted(rel & found)
        if not cases:
            continue
        pts: dict[str, int] = {}
        why_s, why_o = [], []
        for f in sup:
            if facts.get(f):
                p = 2 if f == "common" or f == "differs" else 1  # (several rolls in the hypothesis' direction: +2)
                b = BUNDLE[f]
                if abs(p) > abs(pts.get(b, 0)):
                    pts[b] = p
                why_s.append({"fact": f, "text": SAY[f], "bundle": b})
        for f in opp:
            if facts.get(f):
                b = BUNDLE[f]
                if 2 >= abs(pts.get(b, 0)):
                    pts[b] = -2
                why_o.append({"fact": f, "text": SAY_AGAINST.get(f, SAY[f]), "bundle": b})
        if facts.get("index_agrees") and any(c.startswith("A") for c in cases):  # 다른 화면과 맞음: +1 at most
            pts.setdefault("다른 화면과 맞음", 1)
            why_s.append({"fact": "index_agrees", "text": SAY["index_agrees"], "bundle": "다른 화면과 맞음"})
        out.append({"id": hid, "side": side, "cases": cases, "score": clip(sum(pts.values()), level), "raw": sum(pts.values()), "bundles": pts,
                    "support": why_s, "oppose": why_o, "check": check})
    return out

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

from .nickname_filter import nickname_problem

ALLOWED_CAPACITIES = frozenset({2, 4, 6, 8, 10, 12})
ALLOWED_CATEGORIES = frozenset({"history", "science", "geography", "general", "art"})
# 방장이 방마다 고르는 온라인 문항 시간(ms). 친구와 푸는 방에는 제한 없음이 없다 — 한 사람이
# 답하지 않으면 방 전체가 마감까지 멈춘다. migration 011의 CHECK와 같은 목록이다.
DEFAULT_QUESTION_TIME_MS = 20_000
ALLOWED_QUESTION_TIMES_MS = frozenset({DEFAULT_QUESTION_TIME_MS, 40_000})
# 혼자 푸는 온라인 판은 «제한 없음»(None, 마감 없음)도 고른다 (PRD 10.1 #9, 소유자 결정). 기다릴
# 사람이 없어서다. DB에서는 문항 시간 NULL이고, migration 013이 그 NULL을 혼자 방과 그 방의 판에만
# 허락한다. 제한 없는 문항의 쓴 시간은 자르지 않고 재되 판의 수명(2시간) 안이다 — 013의
# match_answers_elapsed_ms_range_check와 같은 상한이다.
UNTIMED_ELAPSED_MS_CAP = 7_200_000
# 판을 여는 데 필요한 세는 사람(방장 + 연결된 참가자)의 수. 방장 혼자서도 연다 — 혼자 하고 싶은
# 사람도 온라인 방을 만들어 푼다(소유자 방향: 언젠가 혼자 하기를 온라인 방 하나로 모은다). 방·세션
# 응답이 `minPlayers`로 싣는다. 이 값을 모르는 이전 API는 둘이었다(화면은 없으면 2로 읽는다).
MIN_MATCH_PLAYERS = 1
# 혼자 푸는 온라인 판의 방 (FR-7.13 3단계, migration 013의 solo_rooms). 홈의 분야 칸이 곧바로 연다 —
# 로비 목록에 남에게 보이지 않고 남이 들어오지 못한다. 방 표의 정원 CHECK(2명부터)를 지키려고 가장
# 작은 정원을 쓴다. 이름은 그 사람에게만 보인다(홈의 «풀던 혼자 판» 줄은 이름 대신 제 말을 쓴다).
SOLO_ROOM_NAME = "혼자 하기"
SOLO_ROOM_CAPACITY = 2
ROOM_NAME_MAX_UNITS = 16
ROOM_PASSWORD_MIN_UNITS = 4
ROOM_PASSWORD_MAX_UNITS = 12
NICKNAME_MAX_UNITS = 10
CHAT_MAX_UNITS = 60
DEFAULT_CHARACTER_ID = "slime-blue"
_CODE_LENGTH = 6
_CHARACTER_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,31}$")


class DomainError(ValueError):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class ValidatedRoom:
    name: str
    category_id: str | None
    capacity: int
    is_public: bool
    password: str | None
    game_mode: bool
    # 혼자 방만 None(제한 없음)일 수 있다 (`validate_solo_room`)
    question_time_ms: int | None = DEFAULT_QUESTION_TIME_MS


@dataclass(frozen=True)
class ValidatedPlayer:
    nickname: str
    character_id: str


def _utf16_units(value: str) -> int:
    """Match JavaScript string-length limits used by the static frontend."""
    return len(value.encode("utf-16-le")) // 2


def _truncate_utf16(value: str, limit: int) -> str:
    kept: list[str] = []
    units = 0
    for character in value:
        width = _utf16_units(character)
        if units + width > limit:
            break
        kept.append(character)
        units += width
    return "".join(kept)


def validate_room(
    *,
    name: str,
    category_id: str | None,
    capacity: int,
    is_public: bool,
    password: str | None,
    game_mode: bool = True,
    question_time_ms: int = DEFAULT_QUESTION_TIME_MS,
) -> ValidatedRoom:
    normalized_name = _visible_text(name)
    if not normalized_name or _utf16_units(normalized_name) > ROOM_NAME_MAX_UNITS:
        raise DomainError("invalid-name", "방 이름은 1자 이상 16자 이하여야 해요.")

    if category_id is not None and category_id not in ALLOWED_CATEGORIES:
        raise DomainError("invalid-category", "지원하지 않는 게임 형식이에요.")

    if type(capacity) is not int or capacity not in ALLOWED_CAPACITIES:
        raise DomainError("invalid-capacity", "인원은 2, 4, 6, 8, 10, 12명 중에서 골라야 해요.")

    public = bool(is_public)
    normalized_password: str | None = None
    if not public:
        normalized_password = str(password or "")
        password_units = _utf16_units(normalized_password)
        if not ROOM_PASSWORD_MIN_UNITS <= password_units <= ROOM_PASSWORD_MAX_UNITS:
            raise DomainError("invalid-password", "비밀번호는 4자 이상 12자 이하여야 해요.")

    validate_question_time(question_time_ms)

    return ValidatedRoom(
        name=normalized_name,
        category_id=category_id,
        capacity=capacity,
        is_public=public,
        password=normalized_password,
        game_mode=True,
        question_time_ms=question_time_ms,
    )


def validate_solo_room(*, category_id: str | None, question_time_ms: int | None) -> ValidatedRoom:
    """혼자 푸는 온라인 판의 방 (FR-7.13 3단계). 분야(전체 도전이면 None)와 문항 시간만 고른다.

    문항 시간은 20초·40초이거나 None(«제한 없음», 마감 없음)이다 (PRD 10.1 #9, 소유자 결정). 혼자
    판에는 기다릴 사람이 없어서다 — 친구와 푸는 방은 그대로 20초·40초뿐이다(`validate_room`).
    비밀번호는 없다: 남은 목록에서 볼 수도, 코드로 들어올 수도 없다.
    """
    if category_id is not None and category_id not in ALLOWED_CATEGORIES:
        raise DomainError("invalid-category", "지원하지 않는 게임 형식이에요.")
    if question_time_ms is not None:
        validate_question_time(question_time_ms)
    return ValidatedRoom(
        name=SOLO_ROOM_NAME,
        category_id=category_id,
        capacity=SOLO_ROOM_CAPACITY,
        is_public=True,
        password=None,
        game_mode=True,
        question_time_ms=question_time_ms,
    )


def validate_question_time(question_time_ms: object) -> int:
    """친구와 푸는 방의 문항 시간은 20초·40초 둘뿐이다. bool·실수·글자·None은 받지 않는다."""
    if type(question_time_ms) is not int or question_time_ms not in ALLOWED_QUESTION_TIMES_MS:
        raise DomainError("invalid-question-time", "문항 시간은 20초나 40초 중에서 골라 주세요.")
    return question_time_ms


# 닉네임 금칙 규칙(PRD 12.1)에 걸렸을 때의 오류. 화면은 코드를 보고 제 말로 옮긴다
# (src/online/rules.ts의 NICKNAME_REJECTION_MESSAGES). 같은 이름은 막지 않는다.
NICKNAME_PROFANITY_CODE = "nickname-profanity"
NICKNAME_PERSONAL_INFO_CODE = "nickname-personal-info"


# 이름에서 뺄 글자: 제어(Cc)·줄·문단 구분자와, 서식(Cf) 가운데 방향을 바꾸거나 폭이 없는 것.
# 남기면 공개 랭킹에 보이지 않는 이름이 서고, 닫히지 않은 방향 뒤집기가 이름 옆의 점수·날짜까지
# 거꾸로 그렸다. 서식 전부를 빼지는 않는다 — ZWJ(👩‍💻)·ZWNJ·깃발 태그는 이름의 일부다.
# 거절하지 않고 빼므로 금칙어 검사(compact가 이미 무시한다)와 화면 규칙은 그대로다
_STRIPPED_CATEGORIES = frozenset({"Cc", "Zl", "Zp"})
_STRIPPED_FORMAT = frozenset(
    "\u061c\u200b\u200e\u200f\u2060\ufeff"
    "\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069"
)


# 폭은 있지만 빈칸으로 그려지는 글자 — 한글 채움 문자와 점자 빈칸. 이것만으로 된 이름이
# 대기실·순위·랭킹에 빈 이름으로 섰다. 빼지는 않고(글자 사이의 것은 이름의 일부일 수 있다)
# 보이는 글자로 세지 않는다
_BLANK = frozenset("\u115f\u1160\u3164\uffa0\u2800")
# 서식(Cf)과 결합 문자(Mn·Me)도 혼자서는 보이지 않는다
_INVISIBLE_CATEGORIES = frozenset({"Cf", "Mn", "Me"})


def _visible_text(value: str | None) -> str:
    """화면(src/online/nickname-rules.ts 의 visibleText)과 같은 규칙이다. 한쪽만 고치지 않는다."""
    text = "".join(
        char for char in str(value or "")
        if char not in _STRIPPED_FORMAT and unicodedata.category(char) not in _STRIPPED_CATEGORIES
    ).strip()
    # 서식·결합 문자·빈칸 글자만 남았으면 보이는 글자가 없다
    visible = any(
        not char.isspace()
        and char not in _BLANK
        and unicodedata.category(char) not in _INVISIBLE_CATEGORIES
        for char in text
    )
    return text if visible else ""


def validate_player(nickname: str | None, character_id: str | None) -> ValidatedPlayer:
    normalized_nickname = _visible_text(nickname) or "손님"
    normalized_nickname = _truncate_utf16(normalized_nickname, NICKNAME_MAX_UNITS)
    problem = nickname_problem(normalized_nickname)
    if problem == "profanity":
        raise DomainError(
            NICKNAME_PROFANITY_CODE,
            "닉네임에 쓸 수 없는 말이 들어 있어요. 다른 닉네임으로 바꿔 주세요.",
        )
    if problem is not None:
        raise DomainError(
            NICKNAME_PERSONAL_INFO_CODE,
            "전화번호·이메일·인터넷 주소처럼 보이는 닉네임은 쓸 수 없어요. "
            "다른 닉네임으로 바꿔 주세요.",
        )

    normalized_character = (
        DEFAULT_CHARACTER_ID if character_id is None else str(character_id).strip()
    )
    if not _CHARACTER_RE.fullmatch(normalized_character):
        raise DomainError("invalid-character", "지원하지 않는 캐릭터 식별자예요.")

    return ValidatedPlayer(
        nickname=normalized_nickname,
        character_id=normalized_character,
    )


def validate_chat(text: str | None) -> str:
    normalized = str(text or "").strip()
    if not normalized:
        raise DomainError("invalid-chat", "보낼 말을 입력해 주세요.")
    return _truncate_utf16(normalized, CHAT_MAX_UNITS)


def normalize_code(value: str | None) -> str:
    normalized = re.sub(r"[^A-Z0-9]", "", str(value or "").upper())
    if len(normalized) != _CODE_LENGTH:
        raise DomainError("invalid-code", "방 코드는 여섯 글자여야 해요.")
    return normalized

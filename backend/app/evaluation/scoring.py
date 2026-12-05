"""Score assembly. Missing measurements stay missing; they are never filled with placeholders."""

from __future__ import annotations

WEIGHTS = {
    "pronunciation": 0.25,
    "grammar": 0.20,
    "fluency": 0.20,
    "vocabulary": 0.15,
    "coherence": 0.20,
}

PACE_BANDS = {
    "beginner": (70, 120),
    "intermediate": (110, 160),
    "advanced": (130, 180),
}

LEVEL_ORDER = ["beginner", "intermediate", "advanced"]

CEFR_BANDS = [
    (40, "A1"),
    (55, "A2"),
    (70, "B1"),
    (80, "B2"),
    (90, "C1"),
    (101, "C2"),
]


def clamp_score(value) -> float | None:
    if value is None:
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return max(0.0, min(100.0, number))


def overall_score(parts: dict[str, float | None]) -> dict:
    present = {key: parts[key] for key in WEIGHTS if parts.get(key) is not None}
    if not present:
        return {
            "score": None,
            "method": "insufficient",
            "weights": {},
            "note": "No skill scores were available, so an overall score was not created.",
        }
    if len(present) == len(WEIGHTS):
        score = sum(present[key] * WEIGHTS[key] for key in WEIGHTS)
        return {
            "score": round(score, 1),
            "method": "standard",
            "weights": WEIGHTS.copy(),
            "note": (
                "Overall = pronunciation×0.25 + grammar×0.20 + fluency×0.20 + "
                "vocabulary×0.15 + coherence×0.20."
            ),
        }
    total_weight = sum(WEIGHTS[key] for key in present)
    used = {key: round(WEIGHTS[key] / total_weight, 4) for key in present}
    score = sum(present[key] * used[key] for key in present)
    missing = [key for key in WEIGHTS if key not in present]
    return {
        "score": round(score, 1),
        "method": "renormalized",
        "weights": used,
        "note": (
            f"{', '.join(missing)} had no score, so it was left out. "
            "The remaining weights were renormalized. The missing skill was not given a placeholder number."
        ),
    }


def timing_fluency(wpm: float | None, pause_ratio: float | None, level: str) -> float | None:
    """Pace and pause continuity only. This is not a clarity or pronunciation score."""
    if wpm is None or pause_ratio is None:
        return None
    low, high = PACE_BANDS.get(level, PACE_BANDS["intermediate"])
    if wpm < low:
        pace = max(0.0, 100 - (low - wpm) * 1.1)
    elif wpm > high:
        pace = max(0.0, 100 - (wpm - high) * 0.9)
    else:
        pace = 100.0
    continuity = max(0.0, 100 - (pause_ratio * 180))
    return round((pace * 0.45) + (continuity * 0.55), 1)


def blend_fluency(timing_score: float | None, ai_score: float | None) -> tuple[float | None, str]:
    if timing_score is None and ai_score is None:
        return None, "unavailable"
    if timing_score is None:
        return round(ai_score, 1), "ai_assessment"
    if ai_score is None:
        return round(timing_score, 1), "measured"
    return round((timing_score * 0.5) + (ai_score * 0.5), 1), "hybrid"


def estimate_cefr(overall_values: list[float]) -> dict:
    if not overall_values:
        return {
            "level": None,
            "confidence": "none",
            "reason": "There are no scored sessions yet, so a CEFR level cannot be estimated.",
        }
    average = sum(overall_values) / len(overall_values)
    label = "A1"
    for ceiling, name in CEFR_BANDS:
        if average < ceiling:
            label = name
            break
    count = len(overall_values)
    if count < 3:
        confidence = "low"
    elif count < 7:
        confidence = "moderate"
    else:
        spread = max(overall_values) - min(overall_values)
        confidence = "moderate" if spread > 25 else "fair"
    return {
        "level": label,
        "confidence": confidence,
        "average": round(average, 1),
        "sessions_used": count,
        "reason": (
            f"This is an estimate from the average overall score of your last {count} scored "
            f"session{'s' if count != 1 else ''} ({round(average, 1)}/100). "
            "It is practice feedback, not an official CEFR exam result. "
            "Confidence stays limited until scores are repeated across different speaking tasks."
        ),
    }


def recommend_next_level(current_level: str, recent: list[dict]) -> dict:
    """Do not promote from a single session. Require repeated evidence at the current level."""
    current = current_level if current_level in LEVEL_ORDER else "beginner"
    if current == "advanced":
        return {
            "ready": False,
            "next_level": None,
            "reason": "You are already on the Advanced path. Keep collecting evidence across interviews, discussions, and presentations.",
        }
    usable = [item for item in recent if item.get("level") == current and item.get("overall") is not None]
    if len(usable) < 3:
        return {
            "ready": False,
            "next_level": LEVEL_ORDER[LEVEL_ORDER.index(current) + 1],
            "reason": "A higher level is not recommended yet. Complete at least 3 scored sessions at your current level first. One strong session is not enough.",
        }
    overalls = [item["overall"] for item in usable]
    skill_keys = ["grammar", "fluency", "vocabulary", "coherence", "pronunciation"]
    skill_avgs = {}
    for key in skill_keys:
        values = [item[key] for item in usable if item.get(key) is not None]
        if values:
            skill_avgs[key] = sum(values) / len(values)
    average = sum(overalls) / len(overalls)
    weakest = min(skill_avgs, key=skill_avgs.get) if skill_avgs else None
    weakest_value = skill_avgs.get(weakest, 0) if weakest else 0
    next_level = LEVEL_ORDER[LEVEL_ORDER.index(current) + 1]
    if average >= 78 and weakest_value >= 68:
        return {
            "ready": True,
            "next_level": next_level,
            "reason": (
                f"Across {len(usable)} sessions at {current}, the average overall score is {average:.1f} "
                f"and the weakest available skill ({weakest}) averages {weakest_value:.1f}. "
                f"You can try {next_level} when you want. SpeakEase will not switch your level automatically."
            ),
        }
    return {
        "ready": False,
        "next_level": next_level,
        "reason": (
            f"Across {len(usable)} sessions at {current}, the average overall score is {average:.1f}. "
            + (
                f"The weakest available skill is {weakest} at {weakest_value:.1f}. "
                if weakest
                else ""
            )
            + "Stay at this level until both the average and the weaker skills are consistently stronger."
        ),
    }


def weakest_skill(averages: dict[str, float | None]) -> str | None:
    usable = {key: value for key, value in averages.items() if value is not None and key in WEIGHTS}
    if not usable:
        return None
    return min(usable, key=usable.get)

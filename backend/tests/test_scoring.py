from app.evaluation.scoring import (
    blend_fluency,
    estimate_cefr,
    overall_score,
    recommend_next_level,
    timing_fluency,
    weakest_skill,
)


def test_standard_overall_formula():
    result = overall_score(
        {"pronunciation": 80, "grammar": 60, "fluency": 70, "vocabulary": 50, "coherence": 90}
    )
    expected = (80 * 0.25) + (60 * 0.20) + (70 * 0.20) + (50 * 0.15) + (90 * 0.20)
    assert result["method"] == "standard"
    assert result["score"] == round(expected, 1)


def test_missing_pronunciation_is_not_invented():
    result = overall_score(
        {"pronunciation": None, "grammar": 80, "fluency": 80, "vocabulary": 80, "coherence": 80}
    )
    assert result["method"] == "renormalized"
    assert result["score"] == 80.0
    assert "pronunciation" not in result["weights"] or result["weights"].get("pronunciation") is None


def test_no_scores_returns_null():
    result = overall_score({key: None for key in ("pronunciation", "grammar", "fluency", "vocabulary", "coherence")})
    assert result["score"] is None


def test_timing_fluency_does_not_reward_rushing():
    calm = timing_fluency(130, 0.05, "intermediate")
    rushed = timing_fluency(230, 0.02, "intermediate")
    assert calm is not None and rushed is not None
    assert calm > rushed


def test_blend_labels_sources():
    score, source = blend_fluency(70, 50)
    assert source == "hybrid"
    assert score == 60
    _, ai_only = blend_fluency(None, 50)
    assert ai_only == "ai_assessment"
    _, measured = blend_fluency(70, None)
    assert measured == "measured"


def test_weakest_skill_ignores_missing_values():
    assert weakest_skill({"pronunciation": None, "grammar": 40, "fluency": 70, "vocabulary": 80, "coherence": 75}) == "grammar"


def test_level_recommendation_needs_repeated_evidence():
    one = [{"level": "beginner", "overall": 95, "grammar": 95, "fluency": 95, "vocabulary": 95, "coherence": 95, "pronunciation": 95}]
    blocked = recommend_next_level("beginner", one)
    assert blocked["ready"] is False
    repeated = [
        {"level": "beginner", "overall": 82, "grammar": 75, "fluency": 80, "vocabulary": 78, "coherence": 76, "pronunciation": 74},
        {"level": "beginner", "overall": 84, "grammar": 77, "fluency": 81, "vocabulary": 79, "coherence": 80, "pronunciation": 73},
        {"level": "beginner", "overall": 80, "grammar": 72, "fluency": 79, "vocabulary": 76, "coherence": 74, "pronunciation": 70},
    ]
    ready = recommend_next_level("beginner", repeated)
    assert ready["ready"] is True
    assert ready["next_level"] == "intermediate"


def test_cefr_estimate_states_low_confidence_for_a_single_session():
    estimate = estimate_cefr([88])
    assert estimate["level"] == "C1"
    assert estimate["confidence"] == "low"
    assert "not an official" in estimate["reason"]

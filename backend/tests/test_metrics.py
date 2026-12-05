from app.evaluation.metrics import filler_report, measure_transcript, repeated_words


def test_fillers_ignore_like():
    text = "I um really like this, you know, and I uh want to try it."
    labels = {item["item"] for item in filler_report(text)}
    assert "filled pause" in labels
    assert "you know" in labels
    assert "like" not in labels


def test_repeated_content_words_are_counted():
    text = "project project project project is late"
    words = {item["word"] for item in repeated_words(text)}
    assert "project" in words


def test_new_words_are_compared_with_earlier_transcripts():
    measured = measure_transcript(
        "I explained the hypothesis clearly.",
        audio_duration_seconds=6,
        segments=[{"start": 0.0, "end": 2.0, "text": "I explained"}, {"start": 3.2, "end": 5.5, "text": "the hypothesis clearly."}],
        prior_texts=["I explained the task."],
    )
    assert measured["wpm"] is not None
    assert "hypothesis" in measured["new_words_encountered"]
    assert measured["pauses"]["count"] >= 1

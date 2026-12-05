"""Transcript and timing metrics. These describe the recording; they are not quality scores."""

from __future__ import annotations

import re

STOPWORDS = {
    "a", "an", "the", "and", "or", "but", "if", "so", "to", "of", "in", "on", "at", "for", "with",
    "from", "by", "as", "is", "am", "are", "was", "were", "be", "been", "being", "it", "this", "that",
    "these", "those", "i", "you", "he", "she", "we", "they", "me", "my", "your", "our", "their", "his",
    "her", "not", "no", "yes", "do", "did", "does", "have", "has", "had", "will", "would", "can",
    "could", "should", "just", "about", "into", "than", "then", "there", "here", "what", "when",
    "where", "who", "why", "how", "which",
}

FILLER_PATTERNS = [
    (r"\b(?:um+|uh+|er+|erm+|hmm+)\b", "filled pause"),
    (r"\byou know\b", "you know"),
    (r"\bsort of\b", "sort of"),
    (r"\bkind of\b", "kind of"),
]


def tokenize(text: str) -> list[str]:
    return re.findall(r"[A-Za-z']+", text.lower())


def sentence_lengths(text: str) -> list[int]:
    parts = re.split(r"[.!?]+", text)
    lengths = []
    for part in parts:
        words = tokenize(part)
        if words:
            lengths.append(len(words))
    return lengths


def filler_report(text: str) -> list[dict]:
    lowered = text.lower()
    found = []
    for pattern, label in FILLER_PATTERNS:
        count = len(re.findall(pattern, lowered))
        if count:
            found.append({"item": label, "count": count})
    return found


def repeated_words(text: str) -> list[dict]:
    tokens = tokenize(text)
    counts: dict[str, int] = {}
    consecutive: dict[str, int] = {}
    previous = None
    run = 1
    for token in tokens:
        counts[token] = counts.get(token, 0) + 1
        if token == previous:
            run += 1
            if run >= 2:
                consecutive[token] = max(consecutive.get(token, 0), run)
        else:
            run = 1
        previous = token
    report = []
    for word, count in counts.items():
        if word in STOPWORDS:
            continue
        if count >= 4 or word in consecutive:
            report.append({"word": word, "count": count, "longest_repeat": consecutive.get(word, 1)})
    report.sort(key=lambda item: item["count"], reverse=True)
    return report[:12]


def content_words(text: str) -> set[str]:
    return {token for token in tokenize(text) if token not in STOPWORDS and len(token) > 2}


def pause_stats(segments: list[dict]) -> dict:
    gaps = []
    for previous, current in zip(segments, segments[1:]):
        try:
            gap = float(current.get("start", 0)) - float(previous.get("end", 0))
        except (TypeError, ValueError):
            continue
        if gap >= 0.7:
            gaps.append(round(gap, 2))
    total_gap = round(sum(gaps), 2)
    return {
        "count": len(gaps),
        "longer_than_seconds": 0.7,
        "total_gap_seconds": total_gap,
        "longest_seconds": max(gaps) if gaps else 0,
        "gaps": gaps[:20],
    }


def measure_transcript(
    text: str,
    *,
    audio_duration_seconds: float | None,
    segments: list[dict] | None,
    prior_texts: list[str],
) -> dict:
    tokens = tokenize(text)
    word_count = len(tokens)
    unique = len(set(tokens))
    diversity = round(unique / word_count, 3) if word_count else None
    lengths = sentence_lengths(text)
    average_length = round(sum(lengths) / len(lengths), 1) if lengths else None
    pauses = pause_stats(segments or [])
    duration = audio_duration_seconds
    wpm = None
    wpm_note = "Speaking speed was not measured because there was no usable audio duration."
    if duration and duration >= 1 and word_count:
        wpm = round(word_count / (duration / 60), 1)
        wpm_note = "Words per minute uses the recognized transcript and the audio duration. Speed is not a quality score."
    elif duration and duration < 1:
        wpm_note = "The audio was too short to measure a stable speaking speed."
    pause_ratio = None
    if duration and duration > 0:
        pause_ratio = min(1.0, pauses["total_gap_seconds"] / duration)
    known = set()
    for prior in prior_texts:
        known.update(content_words(prior))
    fresh = sorted(content_words(text) - known)
    return {
        "word_count": word_count,
        "wpm": wpm,
        "wpm_note": wpm_note,
        "audio_duration_seconds": round(duration, 2) if duration is not None else None,
        "filler_words": filler_report(text),
        "repeated_words": repeated_words(text),
        "pauses": pauses,
        "pause_ratio": round(pause_ratio, 3) if pause_ratio is not None else None,
        "avg_sentence_length": average_length,
        "vocabulary_diversity": diversity,
        "vocabulary_diversity_note": "Type-token ratio of recognized words in this session.",
        "new_words_encountered": fresh[:30],
        "new_words_note": "Content words in this transcript that did not appear in your earlier saved transcripts. Encountered does not mean learned.",
    }

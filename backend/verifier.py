"""Deterministic Quote-Verification Gate and non-overlapping span builder.

"The model proposes. The backend checks."
Every quote emitted by an LLM is verified deterministically against exact
character spans in `source_text`. Fabricated or paraphrased quotes are rejected,
and no span is ever double-tagged across CONFIRMED and UNCLEAR.
"""

from __future__ import annotations

from dataclasses import dataclass
import re

from backend.schemas import (
    ConfirmedItem,
    ConflictItem,
    HighlightKind,
    HighlightSegment,
    LLMExtractionResult,
    MissingDecision,
    QuoteSpan,
    UnclearItem,
)

_QUOTE_WRAPPERS = "\"'“”‘’`"
_NORMALIZE_CHAR_MAP = {
    "\u2018": "'",
    "\u2019": "'",
    "\u201c": '"',
    "\u201d": '"',
    "\u00a0": " ",
}
_KIND_PRECEDENCE: dict[HighlightKind, int] = {
    "PLAIN": 0,
    "CONFIRMED": 1,
    "UNCLEAR": 2,
    "CONFLICT": 3,
}
_PURE_VAGUE_TOKENS = frozenset(
    {
        "modern",
        "simple",
        "quickly",
        "asap",
        "fast",
        "soon",
        "urgent",
        "urgently",
        "clean",
        "affordable",
        "cheap",
        "flexible",
        "smart",
        "nice",
        "good",
        "great",
        "intuitive",
        "seamless",
        "user-friendly",
        "sleek",
        "minimal",
        "responsive",
        "scalable",
    }
)


def _is_purely_vague_quote(quote: str) -> bool:
    words = [w.strip(".,!?:;\"'()[]{}-").lower() for w in quote.split()]
    tokens = [w for w in words if w]
    return bool(tokens) and all(tok in _PURE_VAGUE_TOKENS for tok in tokens)


@dataclass(frozen=True)
class _SpanRecord:
    start: int
    end: int
    kind: HighlightKind
    item_id: str


@dataclass
class VerificationOutcome:
    confirmed_items: list[ConfirmedItem]
    unclear_items: list[UnclearItem]
    promoted_missing_decisions: list[MissingDecision]
    conflicts: list[ConflictItem]
    highlight_segments: list[HighlightSegment]
    total_quotes_proposed: int
    verified_quotes_count: int
    rejected_quotes: list[str]
    downgraded_items_count: int
    dropped_conflicts_count: int
    deduped_unclear_spans_count: int


def _clean_candidate_quote(raw_quote: str) -> str:
    """Strip surrounding wrapper quotes/whitespace introduced by JSON serialization."""
    cleaned = raw_quote.strip()
    while len(cleaned) >= 2 and cleaned[0] in _QUOTE_WRAPPERS and cleaned[-1] in _QUOTE_WRAPPERS:
        if cleaned[0] == cleaned[-1] or (cleaned[0] in "“‘" and cleaned[-1] in "”’"):
            cleaned = cleaned[1:-1].strip()
        else:
            break
    return cleaned


def _normalized_with_map(text: str) -> tuple[str, list[tuple[int, int]]]:
    """Normalize trivial typography/whitespace while preserving exact source offsets."""
    norm_chars: list[str] = []
    index_map: list[tuple[int, int]] = []
    in_space = False

    for idx, ch in enumerate(text):
        mapped = _NORMALIZE_CHAR_MAP.get(ch, ch)
        if mapped.isspace():
            if not in_space and norm_chars:
                norm_chars.append(" ")
                index_map.append((idx, idx + 1))
            in_space = True
        else:
            norm_chars.append(mapped)
            index_map.append((idx, idx + 1))
            in_space = False

    if norm_chars and norm_chars[-1] == " ":
        norm_chars.pop()
        index_map.pop()

    return "".join(norm_chars), index_map


def _find_exact_occurrences(
    haystack: str, needle: str, case_insensitive: bool = False
) -> list[tuple[int, int]]:
    if not needle:
        return []
    h = haystack.lower() if case_insensitive else haystack
    n = needle.lower() if case_insensitive else needle
    spans: list[tuple[int, int]] = []
    pos = 0
    while True:
        idx = h.find(n, pos)
        if idx == -1:
            break
        spans.append((idx, idx + len(needle)))
        pos = idx + 1
    return spans


def _pick_best_span(
    candidates: list[tuple[int, int]],
    used_spans: set[tuple[int, int]],
) -> tuple[int, int] | None:
    if not candidates:
        return None
    for span in candidates:
        if span not in used_spans:
            return span
    return candidates[0]


def verify_quote_span(
    source_text: str,
    raw_quote: str,
    used_spans: set[tuple[int, int]] | None = None,
) -> QuoteSpan | None:
    """Resolve `raw_quote` to an exact `[start, end]` span inside `source_text`.

    Only verbatim substrings (or exact typography/whitespace-normalized or
    case-normalized matches mapping directly to source offsets) pass.
    Paraphrases and ellipsis snippets are strictly rejected.
    """
    if used_spans is None:
        used_spans = set()

    candidate = _clean_candidate_quote(raw_quote)
    if len(candidate) < 2 or "..." in candidate or "…" in candidate:
        return None

    # Pass 1: exact substring match
    exact_hits = _find_exact_occurrences(source_text, candidate, case_insensitive=False)
    chosen = _pick_best_span(exact_hits, used_spans)
    if chosen is not None:
        start, end = chosen
        return QuoteSpan(quote=source_text[start:end], start=start, end=end)

    # Pass 2: exact case-insensitive verbatim match
    ci_hits = _find_exact_occurrences(source_text, candidate, case_insensitive=True)
    chosen = _pick_best_span(ci_hits, used_spans)
    if chosen is not None:
        start, end = chosen
        return QuoteSpan(quote=source_text[start:end], start=start, end=end)

    # Pass 3: exact match after collapsing whitespace / smart-quote normalization
    norm_source, idx_map = _normalized_with_map(source_text)
    norm_candidate = re.sub(
        r"\s+",
        " ",
        "".join(_NORMALIZE_CHAR_MAP.get(c, c) for c in candidate),
    ).strip()

    if len(norm_candidate) >= 2:
        for case_insensitive in (False, True):
            norm_hits = _find_exact_occurrences(
                norm_source, norm_candidate, case_insensitive=case_insensitive
            )
            mapped_hits = [
                (idx_map[s][0], idx_map[e - 1][1])
                for s, e in norm_hits
                if s < len(idx_map) and (e - 1) < len(idx_map)
            ]
            chosen = _pick_best_span(mapped_hits, used_spans)
            if chosen is not None:
                start, end = chosen
                return QuoteSpan(quote=source_text[start:end], start=start, end=end)

    return None


def build_highlight_segments(
    source_text: str,
    span_records: list[_SpanRecord],
) -> list[HighlightSegment]:
    """Flatten potentially overlapping spans into contiguous, non-overlapping segments.

    Precedence when spans overlap: CONFLICT > UNCLEAR > CONFIRMED > PLAIN.
    Invariant: `"".join(seg.text for seg in segments) == source_text`.
    """
    text_len = len(source_text)
    if text_len == 0:
        return []

    valid = [rec for rec in span_records if 0 <= rec.start < rec.end <= text_len]
    if not valid:
        return [
            HighlightSegment(
                text=source_text,
                start=0,
                end=text_len,
                kind="PLAIN",
                item_ids=[],
            )
        ]

    boundaries = sorted(
        {0, text_len} | {rec.start for rec in valid} | {rec.end for rec in valid}
    )

    segments: list[HighlightSegment] = []
    for seg_start, seg_end in zip(boundaries, boundaries[1:]):
        if seg_start >= seg_end:
            continue
        covering = [
            rec for rec in valid if rec.start <= seg_start and rec.end >= seg_end
        ]
        if not covering:
            kind: HighlightKind = "PLAIN"
            item_ids: list[str] = []
        else:
            covering_sorted = sorted(
                covering,
                key=lambda r: _KIND_PRECEDENCE[r.kind],
                reverse=True,
            )
            kind = covering_sorted[0].kind
            item_ids = list(dict.fromkeys(rec.item_id for rec in covering_sorted))

        if (
            segments
            and segments[-1].kind == kind
            and segments[-1].item_ids == item_ids
            and segments[-1].end == seg_start
        ):
            prev = segments[-1]
            segments[-1] = HighlightSegment(
                text=source_text[prev.start : seg_end],
                start=prev.start,
                end=seg_end,
                kind=kind,
                item_ids=item_ids,
            )
        else:
            segments.append(
                HighlightSegment(
                    text=source_text[seg_start:seg_end],
                    start=seg_start,
                    end=seg_end,
                    kind=kind,
                    item_ids=item_ids,
                )
            )

    return segments


def verify_extraction(
    source_text: str,
    extraction: LLMExtractionResult,
) -> VerificationOutcome:
    """Verify all LLM-proposed quotes and enforce zero double-tagging across CONFIRMED and UNCLEAR."""
    verified_confirmed: list[ConfirmedItem] = []
    verified_unclear: list[UnclearItem] = []
    promoted_missing: list[MissingDecision] = []
    verified_conflicts: list[ConflictItem] = []

    span_records: list[_SpanRecord] = []
    used_spans: set[tuple[int, int]] = set()
    confirmed_coords: set[tuple[int, int]] = set()
    rejected_quotes: list[str] = []
    total_quotes_proposed = 0
    verified_quotes_count = 0
    downgraded_items_count = 0
    dropped_conflicts_count = 0
    deduped_unclear_spans_count = 0

    # 1. Verify CONFIRMED items first
    for item in extraction.confirmed_items:
        matched: list[QuoteSpan] = []
        seen_in_item: set[tuple[int, int]] = set()
        candidate_used = set(used_spans)
        for q in item.quotes:
            if not q or not q.strip():
                continue
            total_quotes_proposed += 1
            span = verify_quote_span(source_text, q, used_spans=candidate_used)
            if span is None:
                rejected_quotes.append(q.strip())
                continue
            coords = (span.start, span.end)
            verified_quotes_count += 1
            if coords not in seen_in_item:
                seen_in_item.add(coords)
                candidate_used.add(coords)
                matched.append(span)

        if matched and all(_is_purely_vague_quote(sp.quote) for sp in matched):
            downgraded_items_count += 1
            for sp in matched:
                coords = (sp.start, sp.end)
                used_spans.add(coords)
                span_records.append(
                    _SpanRecord(
                        start=sp.start,
                        end=sp.end,
                        kind="UNCLEAR",
                        item_id=item.id,
                    )
                )
            quoted_terms = ", ".join(f"'{sp.quote}'" for sp in matched)
            verified_unclear.append(
                UnclearItem(
                    id=item.id,
                    title=item.title,
                    why_unclear=(
                        f"Quoted wording contains only subjective terms ({quoted_terms}) "
                        "and must be clarified before treating as confirmed scope."
                    ),
                    area=item.area,
                    area_id=item.area_id,
                    spans=matched,
                    downgraded_from_confirmed=True,
                )
            )
        elif matched:
            for sp in matched:
                coords = (sp.start, sp.end)
                used_spans.add(coords)
                confirmed_coords.add(coords)
                span_records.append(
                    _SpanRecord(
                        start=sp.start,
                        end=sp.end,
                        kind="CONFIRMED",
                        item_id=item.id,
                    )
                )
            verified_confirmed.append(
                ConfirmedItem(
                    id=item.id,
                    title=item.title,
                    detail=item.detail,
                    area=item.area,
                    area_id=item.area_id,
                    spans=matched,
                )
            )
        else:
            downgraded_items_count += 1
            verified_unclear.append(
                UnclearItem(
                    id=item.id,
                    title=item.title,
                    why_unclear=(
                        f"Quote Gate could not match this claim verbatim in the original text "
                        f"({item.detail}). Confirm directly with the user."
                    ),
                    area=item.area,
                    area_id=item.area_id,
                    spans=[],
                    downgraded_from_confirmed=True,
                )
            )

    # 2. Verify UNCLEAR items, strictly disallowing exact spans already tagged as CONFIRMED
    for item in extraction.unclear_items:
        matched: list[QuoteSpan] = []
        seen_in_item: set[tuple[int, int]] = set()
        had_only_confirmed_duplicate = False
        proposed_for_item = 0

        for q in item.quotes:
            if not q or not q.strip():
                continue
            proposed_for_item += 1
            total_quotes_proposed += 1
            span = verify_quote_span(source_text, q, used_spans=used_spans)
            if span is None:
                rejected_quotes.append(q.strip())
                continue
            coords = (span.start, span.end)
            if coords in confirmed_coords:
                # Never double-tag the exact same span in both CONFIRMED and UNCLEAR
                deduped_unclear_spans_count += 1
                had_only_confirmed_duplicate = True
                continue
            verified_quotes_count += 1
            if coords not in seen_in_item:
                seen_in_item.add(coords)
                used_spans.add(coords)
                matched.append(span)
                span_records.append(
                    _SpanRecord(
                        start=span.start,
                        end=span.end,
                        kind="UNCLEAR",
                        item_id=item.id,
                    )
                )

        if not matched and had_only_confirmed_duplicate:
            # The LLM tried to double-tag a confirmed phrase because a decision was missing;
            # keep the gap actionable under Missing Decisions without amber-highlighting confirmed text.
            promoted_missing.append(
                MissingDecision(
                    id=item.id,
                    area=item.area,
                    area_id=item.area_id,
                    brief_field=item.brief_field,
                    title=item.title,
                    impact=item.why_unclear,
                    suggested_options=item.suggested_options,
                )
            )
            continue

        if matched or proposed_for_item == 0:
            verified_unclear.append(
                UnclearItem(
                    id=item.id,
                    title=item.title,
                    why_unclear=item.why_unclear,
                    area=item.area,
                    area_id=item.area_id,
                    brief_field=item.brief_field,
                    spans=matched,
                    downgraded_from_confirmed=False,
                    suggested_options=item.suggested_options,
                )
            )
        else:
            # Quotes were supplied but all failed verification; keep unclear with empty spans
            verified_unclear.append(
                UnclearItem(
                    id=item.id,
                    title=item.title,
                    why_unclear=item.why_unclear,
                    area=item.area,
                    area_id=item.area_id,
                    brief_field=item.brief_field,
                    spans=[],
                    downgraded_from_confirmed=False,
                    suggested_options=item.suggested_options,
                )
            )

    # 3. Verify CONFLICTS (both quotes must verify to distinct spans)
    for conflict in extraction.conflicts:
        total_quotes_proposed += 2
        span_a = verify_quote_span(source_text, conflict.quote_a, used_spans=set())
        span_b = verify_quote_span(source_text, conflict.quote_b, used_spans=set())

        if span_a is None:
            rejected_quotes.append(conflict.quote_a.strip())
        else:
            verified_quotes_count += 1

        if span_b is None:
            rejected_quotes.append(conflict.quote_b.strip())
        else:
            verified_quotes_count += 1

        if (
            span_a is None
            or span_b is None
            or (span_a.start, span_a.end) == (span_b.start, span_b.end)
        ):
            dropped_conflicts_count += 1
            continue

        verified_conflicts.append(
            ConflictItem(
                id=conflict.id,
                summary=conflict.summary,
                span_a=span_a,
                span_b=span_b,
                resolution_question=conflict.resolution_question,
                area_id=conflict.area_id,
                brief_field=conflict.brief_field,
                suggested_options=conflict.suggested_options,
            )
        )
        span_records.append(
            _SpanRecord(
                start=span_a.start,
                end=span_a.end,
                kind="CONFLICT",
                item_id=conflict.id,
            )
        )
        span_records.append(
            _SpanRecord(
                start=span_b.start,
                end=span_b.end,
                kind="CONFLICT",
                item_id=conflict.id,
            )
        )

    highlight_segments = build_highlight_segments(source_text, span_records)

    return VerificationOutcome(
        confirmed_items=verified_confirmed,
        unclear_items=verified_unclear,
        promoted_missing_decisions=promoted_missing,
        conflicts=verified_conflicts,
        highlight_segments=highlight_segments,
        total_quotes_proposed=total_quotes_proposed,
        verified_quotes_count=verified_quotes_count,
        rejected_quotes=rejected_quotes,
        downgraded_items_count=downgraded_items_count,
        dropped_conflicts_count=dropped_conflicts_count,
        deduped_unclear_spans_count=deduped_unclear_spans_count,
    )

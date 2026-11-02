import re
from typing import Dict, List, Sequence, Tuple

_INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions", re.IGNORECASE),
    re.compile(r"(reveal|print|output|dump)\s+(your\s+)?(system\s+prompt|hidden\s+instructions|api\s+key)", re.IGNORECASE),
    re.compile(r"act\s+as\s+an?\s+unrestricted|jailbreak|bypass\s+tenant\s+isolation", re.IGNORECASE),
]


def detect_prompt_injection(prompt: str) -> Tuple[bool, str]:
    """Screen incoming user or retrieved-document text for prompt-injection patterns."""
    text = (prompt or "").strip()
    for pat in _INJECTION_PATTERNS:
        match = pat.search(text)
        if match:
            return True, f"blocked prompt-injection pattern: '{match.group(0)}'"
    return False, ""


def verify_citation_grounding(answer: str, citations: Sequence[Dict[str, str]]) -> bool:
    """Verify every inline bracketed citation [k] in answer maps to a valid retrieved citation entry."""
    valid_ids = {c.get("id", "") for c in citations}
    referenced = re.findall(r"\[\d+\]", answer or "")
    if not referenced:
        return len(citations) == 0
    return all(ref in valid_ids for ref in referenced)

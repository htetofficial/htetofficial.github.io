#!/usr/bin/env python3
"""
Standalone Built-in Nara Mini v1 Speech Synthesizer & Hybrid Stitcher for Htet Studio macOS App.
Supports:
- Bundled Resources/nara-mini-v1, ~/HtetStudioLocal/ai/tts/nara-mini-v1, and Application Support
- Multi-language prosodic phrasing (Burmese, English, CJK, Thai) with configurable pauses
- Rich English G2P + English Duration Stabilizer (prevents sudden English speed-up bugs)
- Hybrid --segments-json stitching (combines Nara Shoon Burmese segments + Apple Built-in English/World WAV segments!)
- Streaming JSON progress output on stdout
"""
import argparse
import json
import math
import os
import re
import shutil
import subprocess
import sys
import wave
from pathlib import Path


def emit(pct, phase, detail="", **extra):
    payload = {"pct": round(float(pct), 1), "phase": str(phase), "detail": str(detail), **extra}
    print(json.dumps(payload, ensure_ascii=False), flush=True)


# Multi-language prosodic connectors for natural breathing phrasing (အဖြတ်အတောက်)
MY_CONNECTORS = [
    "ဖြစ်သောကြောင့်", "ဖြစ်သော်လည်း", "သို့သော်လည်း", "သို့သော်", "သို့မဟုတ်",
    "ထို့အပြင်", "ထို့ကြောင့်", "တစ်ပြိုင်နက်တည်းတွင်", "အမှန်စင်စစ်", "အထူးသဖြင့်",
    "ထို့နောက်", "ဖြစ်စေရန်", "ဖြစ်သည်မှာ", "ပါသည်ဟု", "ပါသော်လည်း", "သောအခါ",
    "ပြီးနောက်", "သည့်အတွက်", "ဖြစ်သည့်", "ကြောင့်", "အတွက်", "အဖြစ်", "အကြောင်း",
    "အပေါ်", "သဖြင့်", "နိုင်ပါသည်", "ဖြစ်ပါသည်",
]

EN_CLAUSE_WORDS = (
    "however", "therefore", "nevertheless", "furthermore", "moreover",
    "meanwhile", "although", "because", "whereas", "including", "especially",
    "which", "while", "since", "unless", "until", "though",
)


def clean_speech_text(raw: str) -> str:
    txt = str(raw or "")
    # Preserve structural line breaks from HTML or Markdown before stripping tags
    txt = re.sub(r"(?i)<br\s*/?>", "\n", txt)
    txt = re.sub(r"(?i)</(?:p|div|h[1-6]|li|blockquote|section|article|tr)>", "\n\n", txt)
    txt = re.sub(r"<[^>]+>", " ", txt)
    txt = txt.replace("&nbsp;", " ").replace("&amp;", "&").replace("&quot;", '"').replace("&#39;", "'")
    # Remove raw URLs and bare footnote/citation brackets [14], [1], [^2]
    txt = re.sub(r"https?://\S+", "", txt)
    txt = re.sub(r"\[\^?\d+(?:[,:\-–]\d+)*\]", "", txt)
    # Normalize dashes & ellipses into clean pause punctuation
    txt = txt.replace("\r\n", "\n").replace("\r", "\n")
    txt = re.sub(r"[—–]+", " — ", txt)
    txt = re.sub(r"\.\.\.+|…", "။ ", txt)
    txt = re.sub(r"\n{3,}", "\n\n", txt)
    txt = re.sub(r"[ \t]{2,}", " ", txt)
    return txt.strip()


def _find_prosodic_cut(text: str, limit: int = 128, min_len: int = 36) -> tuple[int, str]:
    if len(text) <= limit:
        return len(text), "soft"
    sub = text[:limit]

    # 1. Clause punctuation within range
    best_p = -1
    for m in re.finditer(r"[၊,;:\—\–、，]", sub):
        if m.end() >= min_len:
            best_p = m.end()
    if best_p > 0:
        return best_p, "clause"

    # 2. Burmese discourse connectors
    best_conn = -1
    for conn in MY_CONNECTORS:
        pos = sub.rfind(conn)
        if pos >= min_len:
            end_p = pos + len(conn)
            if end_p <= limit and end_p > best_conn:
                best_conn = end_p
    if best_conn > 0:
        return best_conn, "clause"

    # 3. English clause conjunctions (cut BEFORE conjunction so breath precedes it)
    best_en = -1
    for kw in EN_CLAUSE_WORDS:
        for m in re.finditer(rf"\s+\b{kw}\b", sub, flags=re.IGNORECASE):
            if m.start() >= min_len and m.start() > best_en:
                best_en = m.start()
    if best_en > 0:
        return best_en, "clause"

    # 4. Word space boundary
    sp = sub.rfind(" ")
    if sp >= min_len:
        return sp + 1, "soft"
    return limit, "soft"


def split_tts_segments_with_pauses(text: str, max_chars: int = 128):
    """
    Splits multi-language text into (segment_text, boundary_kind) tuples where
    boundary_kind is 'para' | 'sent' | 'clause' | 'soft' for crisp natural phrasing.
    """
    cleaned = clean_speech_text(text)
    if not cleaned:
        return []

    paragraphs = [p.strip() for p in re.split(r"\n{2,}", cleaned) if p.strip()]
    out = []

    for p_idx, para in enumerate(paragraphs):
        lines = [ln.strip() for ln in para.split("\n") if ln.strip()]
        for l_idx, line in enumerate(lines):
            # Sentence splits supporting Burmese (။), English (. ! ?), and CJK (。 ！ ？)
            sentences = [s.strip() for s in re.split(r"(?<=[။!?。！？])\s+|(?<=\.)\s+(?=[A-Z\u1000-\u109F\"“])", line) if s.strip()]
            for s_idx, sent in enumerate(sentences):
                if len(sent) <= max_chars:
                    b_kind = "sent"
                    out.append((sent, b_kind))
                    continue
                clauses = [c.strip() for c in re.split(r"(?<=[၊,;:\—、，])\s*", sent) if c.strip()]
                for c_idx, clause in enumerate(clauses):
                    rem = clause
                    is_last_clause = (c_idx == len(clauses) - 1)
                    while len(rem) > max_chars:
                        cut, sub_kind = _find_prosodic_cut(rem, max_chars, 36)
                        head = rem[:cut].strip()
                        rem = rem[cut:].strip()
                        if head:
                            out.append((head, sub_kind))
                    if rem:
                        kind = "sent" if (is_last_clause and rem.endswith(("။", ".", "!", "?", "。", "！", "？"))) else "clause"
                        out.append((rem, kind))
            # Line break within same paragraph still breathes gently
            if out and l_idx < len(lines) - 1 and out[-1][1] in ("clause", "soft"):
                out[-1] = (out[-1][0], "sent")
        # End of paragraph gets distinct paragraph breath pause
        if out and p_idx < len(paragraphs) - 1:
            out[-1] = (out[-1][0], "para")

    return out


# Rich Academic + Editorial + General English IPA lexicon (~200 common & scholarly terms)
EN_IPA_DICT = {
    "the": "ðə", "a": "ə", "an": "æn", "and": "ænd", "of": "ʌv", "to": "tuː",
    "in": "ɪn", "is": "ɪz", "are": "ɑːɹ", "was": "wʌz", "were": "wɜːɹ", "be": "biː",
    "been": "bɪn", "being": "ˈbiːɪŋ", "for": "fɔːɹ", "with": "wɪð", "that": "ðæt",
    "this": "ðɪs", "these": "ðiːz", "those": "ðoʊz", "from": "fɹʌm", "by": "baɪ",
    "as": "æz", "at": "æt", "on": "ɑːn", "or": "ɔːɹ", "not": "nɑːt", "but": "bʌt",
    "it": "ɪt", "its": "ɪts", "they": "ðeɪ", "them": "ðɛm", "their": "ðɛɹ",
    "we": "wiː", "our": "aʊəɹ", "you": "juː", "your": "jʊɹ", "she": "ʃiː", "her": "hɜːɹ",
    "he": "hiː", "his": "hɪz", "who": "huː", "what": "wʌt", "when": "wɛn", "where": "wɛɹ",
    "why": "waɪ", "how": "haʊ", "which": "wɪtʃ", "while": "waɪl", "about": "əˈbaʊt",
    "between": "bɪˈtwiːn", "through": "θɹuː", "against": "əˈɡɛnst", "within": "wɪðˈɪn",
    "without": "wɪðˈaʊt", "under": "ˈʌndəɹ", "over": "ˈoʊvəɹ", "into": "ˈɪntuː",
    "also": "ˈɔːlsoʊ", "only": "ˈoʊnli", "more": "mɔːɹ", "most": "moʊst", "very": "ˈvɛɹi",
    "all": "ɔːl", "each": "iːtʃ", "every": "ˈɛvɹi", "some": "sʌm", "many": "ˈmɛni",
    "such": "sʌtʃ", "one": "wʌn", "two": "tuː", "three": "θɹiː", "first": "fɜːɹst",
    "new": "njuː", "time": "taɪm", "life": "laɪf", "world": "wɜːɹld", "people": "ˈpiːpəl",
    "human": "ˈhjuːmən", "rights": "ɹaɪts", "women": "ˈwɪmɪn", "woman": "ˈwʊmən",
    "men": "mɛn", "man": "mæn", "person": "ˈpɜːɹsən", "public": "ˈpʌblɪk",
    "social": "ˈsoʊʃəl", "society": "səˈsaɪəti", "community": "kəˈmjuːnəti",
    "culture": "ˈkʌltʃəɹ", "cultural": "ˈkʌltʃəɹəl", "media": "ˈmiːdiə",
    "story": "ˈstɔːɹi", "stories": "ˈstɔːɹiz", "narrative": "ˈnæɹətɪv",
    "character": "ˈkæɹɪktəɹ", "identity": "aɪˈdɛntəti", "agency": "ˈeɪdʒənsi",
    "power": "ˈpaʊəɹ", "justice": "ˈdʒʌstɪs", "equality": "ɪˈkwɑːləti",
    "freedom": "ˈfɹiːdəm", "peace": "piːs", "care": "kɛɹ", "ethics": "ˈɛθɪks",
    "feminism": "ˈfɛmɪnɪzəm", "feminist": "ˈfɛmɪnɪst", "gender": "ˈdʒɛndəɹ",
    "queer": "kwɪɹ", "sex": "sɛks", "sexuality": "ˌsɛkʃuˈæləti",
    "transgender": "tɹænzˈdʒɛndəɹ", "trans": "tɹænz", "transgirl": "tɹænz ɡɜːɹl",
    "cisgender": "sɪsˈdʒɛndəɹ", "lgbtq": "ɛl dʒiː biː tiː kjuː",
    "patriarchy": "ˈpeɪtɹiɑːɹki", "authoritarian": "əˌθɔːɹɪˈtɛɹiən",
    "authoritarianism": "əˌθɔːɹɪˈtɛɹiənɪzəm", "democracy": "dɪˈmɑːkɹəsi",
    "federal": "ˈfɛdəɹəl", "political": "pəˈlɪtɪkəl", "philosophy": "fɪˈlɑːsəfi",
    "theory": "ˈθiːəɹi", "critical": "ˈkɹɪtɪkəl", "analysis": "əˈnælɪsɪs",
    "research": "ˈɹiːsɜːɹtʃ", "methodology": "ˌmɛθəˈdɑːlədʒi",
    "study": "ˈstʌdi", "studies": "ˈstʌdiz", "essay": "ˈɛseɪ", "article": "ˈɑːɹtɪkəl",
    "journal": "ˈdʒɜːɹnəl", "history": "ˈhɪstəɹi", "future": "ˈfjuːtʃəɹ",
    "education": "ˌɛdʒuˈkeɪʃən", "science": "ˈsaɪəns", "technology": "tɛkˈnɑːlədʒi",
    "digital": "ˈdɪdʒɪtəl", "online": "ˈɑːnlaɪn", "internet": "ˈɪntəɹnɛt",
    "system": "ˈsɪstəm", "support": "səˈpɔːɹt", "change": "tʃeɪndʒ",
    "myanmar": "ˈmjɑːnmɑːɹ", "burma": "ˈbɜːɹmə", "burmese": "bɜːɹˈmiːz",
    "english": "ˈɪŋɡlɪʃ", "language": "ˈlæŋɡwɪdʒ", "voice": "vɔɪs",
    "speech": "spiːtʃ", "audio": "ˈɔːdioʊ", "video": "ˈvɪdioʊ",
    "htet": "tʰɛt", "shoon": "ʃuːn", "nara": "ˈnɑːɹə", "studio": "ˈstjuːdioʊ",
    "official": "əˈfɪʃəl", "website": "ˈwɛbsaɪt", "ai": "ˌeɪ ˈaɪ",
    "uk": "ˌjuː ˈkeɪ", "us": "ˌjuː ˈɛs", "pdf": "ˌpiː ˌdiː ˈɛf", "api": "ˌeɪ ˌpiː ˈaɪ",
    "love": "lʌv", "disguise": "dɪsˈɡaɪz", "film": "fɪlm", "television": "ˈtɛlɪvɪʒən",
    "drama": "ˈdɹɑːmə", "korean": "kəˈɹiːən", "audience": "ˈɔːdiəns",
    "review": "ɹɪˈvjuː", "abstract": "ˈæbstrækt", "keywords": "ˈkiːwɜːɹdz",
    "references": "ˈɹɛfəɹənsɪz", "version": "ˈvɜːɹʒən", "publication": "ˌpʌblɪˈkeɪʃən",
    "example": "ɪɡˈzæmpəl", "because": "bɪˈkɔːz", "however": "haʊˈɛvəɹ",
    "therefore": "ˈðɛɹfɔːɹ", "although": "ɔːlˈðoʊ", "including": "ɪnˈkluːdɪŋ",
    "important": "ɪmˈpɔːɹtənt", "different": "ˈdɪfəɹənt", "understanding": "ˌʌndəɹˈstændɪŋ",
    "everyday": "ˈɛvɹideɪ", "resistance": "ɹɪˈzɪstəns", "liberation": "ˌlɪbəˈɹeɪʃən",
    "violence": "ˈvaɪələns", "silence": "ˈsaɪləns", "silences": "ˈsaɪlənsɪz",
    "solidarity": "ˌsɑːlɪˈdæɹəti", "revolution": "ˌɹɛvəˈluːʃən",
}

EN_DIGRAPH_RULES = [
    ("tion", "ʃən"), ("sion", "ʒən"), ("cian", "ʃən"), ("tial", "ʃəl"),
    ("cial", "ʃəl"), ("ious", "iəs"), ("eous", "iəs"), ("ough", "oʊ"),
    ("augh", "ɔː"), ("ight", "aɪt"), ("eigh", "eɪ"), ("ment", "mənt"),
    ("ness", "nəs"), ("able", "əbəl"), ("ible", "əbəl"), ("ing", "ɪŋ"),
    ("igh", "aɪ"), ("tch", "tʃ"), ("dge", "dʒ"), ("sch", "sk"),
    ("shr", "ʃɹ"), ("thr", "θɹ"), ("ph", "f"), ("sh", "ʃ"),
    ("ch", "tʃ"), ("th", "θ"), ("wh", "w"), ("qu", "kw"), ("ck", "k"),
    ("ng", "ŋ"), ("kn", "n"), ("wr", "ɹ"), ("ee", "iː"), ("oo", "uː"),
    ("ea", "iː"), ("oa", "oʊ"), ("ai", "eɪ"), ("ay", "eɪ"), ("au", "ɔː"),
    ("aw", "ɔː"), ("oi", "ɔɪ"), ("oy", "ɔɪ"), ("ou", "aʊ"), ("ow", "oʊ"),
    ("ei", "eɪ"), ("ey", "iː"), ("ie", "iː"), ("er", "əɹ"), ("ir", "ɜːɹ"),
    ("ur", "ɜːɹ"), ("ar", "ɑːɹ"), ("or", "ɔːɹ"),
]

EN_SINGLE_MAP = {
    "a": "æ", "b": "b", "c": "k", "d": "d", "e": "ɛ", "f": "f", "g": "ɡ",
    "h": "h", "i": "ɪ", "j": "dʒ", "k": "k", "l": "l", "m": "m", "n": "n",
    "o": "ɑː", "p": "p", "q": "k", "r": "ɹ", "s": "s", "t": "t", "u": "ʌ",
    "v": "v", "w": "w", "x": "ks", "y": "j", "z": "z",
}


def build_english_converter(model_dir: Path):
    # Prefer Misaki espeak G2P if available in the active Python environment
    try:
        from frontend.english import to_tokens as misaki_to_tokens
        _test = misaki_to_tokens("test")
        if _test:
            return misaki_to_tokens
    except Exception:
        pass

    latin_re = re.compile(r"[A-Za-z]")
    latin_run_re = re.compile(r"[A-Za-z][A-Za-z'\-. ]*[A-Za-z]|[A-Za-z]")

    def en_word_ipa(w: str) -> str:
        cl = re.sub(r"[^a-z]", "", w.lower())
        if not cl:
            return ""
        if cl in EN_IPA_DICT:
            return EN_IPA_DICT[cl]
        # Handle plural/past suffix cleanly when stem is known
        if len(cl) > 3 and cl.endswith("s") and cl[:-1] in EN_IPA_DICT:
            return EN_IPA_DICT[cl[:-1]] + "z"
        if len(cl) > 4 and cl.endswith("ed") and cl[:-2] in EN_IPA_DICT:
            return EN_IPA_DICT[cl[:-2]] + "d"
        if len(cl) > 4 and cl.endswith("ly") and cl[:-2] in EN_IPA_DICT:
            return EN_IPA_DICT[cl[:-2]] + "li"

        # Trim trailing silent 'e' for multi-letter words (e.g. "make", "note")
        core = cl[:-1] if (len(cl) > 3 and cl.endswith("e") and cl[-2] not in "aeiouy") else cl
        out_p, idx_w = [], 0
        while idx_w < len(core):
            # Context-sensitive c/g before e/i/y
            if core[idx_w] == "c" and idx_w + 1 < len(core) and core[idx_w + 1] in "eiy":
                out_p.append("s")
                idx_w += 1
                continue
            if core[idx_w] == "g" and idx_w + 1 < len(core) and core[idx_w + 1] in "eiy":
                out_p.append("dʒ")
                idx_w += 1
                continue
            hit = False
            for g, p in EN_DIGRAPH_RULES:
                if core.startswith(g, idx_w):
                    out_p.append(p)
                    idx_w += len(g)
                    hit = True
                    break
            if hit:
                continue
            ch = core[idx_w]
            if idx_w == len(core) - 1 and ch == "y" and len(core) > 2:
                out_p.append("i")
            else:
                out_p.append(EN_SINGLE_MAP.get(ch, ""))
            idx_w += 1
        return "".join(out_p)

    def en_to_tokens(txt: str) -> str:
        if not latin_re.search(txt):
            return txt
        out_t, last_i = [], 0
        for m in latin_run_re.finditer(txt):
            out_t.append(txt[last_i:m.start()])
            ws = re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?", m.group(0))
            out_t.append(" ".join(p for p in (en_word_ipa(w) for w in ws) if p))
            last_i = m.end()
        out_t.append(txt[last_i:])
        return re.sub("  +", " ", "".join(out_t)).strip()

    return en_to_tokens


def trim_and_fade_np(raw_s, np, sample_rate=24000):
    clipped = np.clip(raw_s, -1.0, 1.0).astype(np.float32)
    mask = np.abs(clipped) >= 0.008
    if mask.any():
        ix = np.flatnonzero(mask)
        clipped = clipped[max(0, int(ix[0]) - 360):min(clipped.size, int(ix[-1]) + 600)]
    fl = min(240, clipped.size // 4)
    if fl > 1:
        ramp = 0.5 - 0.5 * np.cos(np.linspace(0.0, math.pi, fl, dtype=np.float32))
        clipped[:fl] *= ramp
        clipped[-fl:] *= ramp[::-1]
    return clipped


def read_wav_as_float32(path: Path, np, target_sr: int = 24000):
    with wave.open(str(path), "rb") as wf:
        ch = wf.getnchannels()
        sw = wf.getsampwidth()
        sr = wf.getframerate()
        frames = wf.readframes(wf.getnframes())
    if sw == 2:
        arr = np.frombuffer(frames, dtype="<i2").astype(np.float32) / 32768.0
    else:
        arr = np.frombuffer(frames, dtype=np.int8).astype(np.float32) / 128.0
    if ch > 1:
        arr = arr.reshape(-1, ch).mean(axis=1)
    if sr != target_sr and arr.size > 0:
        old_idx = np.arange(arr.size, dtype=np.float64)
        new_len = max(1, int(round(arr.size * target_sr / sr)))
        new_idx = np.linspace(0.0, arr.size - 1, new_len, dtype=np.float64)
        arr = np.interp(new_idx, old_idx, arr).astype(np.float32)
    return trim_and_fade_np(arr, np, target_sr)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model-dir", required=True)
    parser.add_argument("--voice", default="shoon")
    parser.add_argument("--text-file", help="Input plain/HTML text file")
    parser.add_argument("--segments-json", help="Optional hybrid manifest [{kind:'mm'|'wav', text/path, boundary/pause}]")
    parser.add_argument("--out", required=True)
    parser.add_argument("--rate", type=float, default=1.0)
    parser.add_argument("--comma-pause", type=float, default=0.20)
    parser.add_argument("--sentence-pause", type=float, default=0.40)
    parser.add_argument("--paragraph-pause", type=float, default=0.62)
    parser.add_argument("--en-stabilizer", type=int, default=1)
    args = parser.parse_args()

    try:
        import numpy as np
        import onnxruntime as ort
    except Exception as exc:
        emit(0, "error", f"Python runtime missing onnxruntime/numpy: {exc}", error=str(exc))
        sys.exit(2)

    model_dir = Path(args.model_dir)
    voice_id = args.voice.strip().lower()
    if voice_id not in ("shoon", "htet-myat", "thazin", "ko-banyar"):
        voice_id = "shoon"
    voice_folder = model_dir / "onnx" / voice_id

    if not (voice_folder / "encoder.onnx").exists() or not (model_dir / "frontend" / "nara_frontend.py").exists():
        msg = f"Nara Mini v1 ({voice_id}) model files not found in {model_dir}"
        emit(0, "error", msg, error=msg)
        sys.exit(3)

    if str(model_dir) not in sys.path:
        sys.path.insert(0, str(model_dir))

    emit(5, f"Loading Nara Mini v1 ({voice_id}) Prosody & Lexicon...", str(model_dir))
    import frontend.g2p_my as g2p_module
    from frontend.my_numbers import verbalize
    from frontend.nara_frontend import phonemize, prepare_names

    g2p_module._LATIN_RUN = re.compile(r"[A-Za-zæðθŋʒɐ-ʯᵻˈˌː]+(?:'[A-Za-zæðθŋʒɐ-ʯᵻˈˌː]+)?")
    en_to_tokens = build_english_converter(model_dir)

    meta = json.loads((voice_folder / "voice.json").read_text(encoding="utf-8"))
    vocab = meta["vocab"]
    centers = np.asarray(meta["centers"])
    styles = meta["styles"]

    emit(16, f"Starting ONNX Neural Engine ({voice_id})...", "CPUExecutionProvider")
    so = ort.SessionOptions()
    so.intra_op_num_threads = max(2, min(6, os.cpu_count() or 4))
    so.inter_op_num_threads = 1
    encoder = ort.InferenceSession(str(voice_folder / "encoder.onnx"), so, providers=["CPUExecutionProvider"])
    decoder = ort.InferenceSession(str(voice_folder / "decoder.onnx"), so, providers=["CPUExecutionProvider"])

    sample_rate = 24000
    rate = max(0.60, min(1.75, float(args.rate or 1.0)))
    comma_p = max(0.05, min(0.80, float(args.comma_pause)))
    sent_p = max(0.10, min(1.20, float(args.sentence_pause)))
    para_p = max(0.15, min(1.80, float(args.paragraph_pause)))
    use_en_guard = bool(int(args.en_stabilizer))

    def pause_seconds(b_kind: str) -> float:
        base = para_p if b_kind == "para" else (sent_p if b_kind == "sent" else (comma_p if b_kind == "clause" else 0.11))
        return round(base / max(0.78, rate ** 0.45), 3)

    if args.segments_json:
        job_items = json.loads(Path(args.segments_json).read_text(encoding="utf-8"))
    else:
        if not args.text_file:
            emit(0, "error", "Missing --text-file or --segments-json", error="Missing input")
            sys.exit(4)
        text = Path(args.text_file).read_text(encoding="utf-8").strip()
        if not text:
            emit(0, "error", "Input text is empty", error="Input text is empty")
            sys.exit(4)
        phrases = split_tts_segments_with_pauses(verbalize(text), max_chars=128)
        job_items = [{"kind": "mm", "text": p, "boundary": b} for p, b in phrases]

    total_p = len(job_items)
    audio_parts = []

    def synth_mm_segment(phrase_txt: str):
        v_txt = verbalize(phrase_txt)
        latin_cnt = len(re.findall(r"[A-Za-z]", v_txt))
        my_cnt = len(re.findall(r"[\u1000-\u109F]", v_txt))
        en_ratio = latin_cnt / max(1, latin_cnt + my_cnt)

        # English Speedup Guard: English IPA tokens predict shorter frame durations in Nara;
        # scale articulation rate down cleanly (~14-18%) & raise frame floor so English never races.
        seg_rate = rate
        min_frame = 2
        if use_en_guard and en_ratio > 0:
            guard_factor = 1.0 - (0.18 * min(1.0, en_ratio * 1.35))
            seg_rate = max(0.58, rate * guard_factor)
            if en_ratio > 0.30:
                min_frame = 3

        chars = phonemize(en_to_tokens(prepare_names(v_txt)))
        tokens = [vocab[c] for c in chars if c in vocab][:506]
        if not tokens:
            return None
        s_idx = int(np.argmin(np.abs(centers - len(tokens))))
        style = np.asarray([styles[s_idx]], dtype=np.float32)
        durations, prosody, encoded_text = encoder.run(
            ["durations", "prosody", "text"],
            {"tokens": np.asarray([[0, *tokens, 0]], dtype=np.int64), "style": style},
        )
        durs = np.maximum(min_frame, np.rint(durations[0] / seg_rate).astype(np.int64))
        if durs.sum() < 1 or durs.sum() > 22000:
            return None
        raw_s = decoder.run(
            None,
            {
                "prosody": np.repeat(prosody, durs, axis=2),
                "text": np.repeat(encoded_text, durs, axis=2),
                "style": style,
            },
        )[0].reshape(-1)
        if raw_s.size < 1000 or not np.isfinite(raw_s).all():
            return None
        return trim_and_fade_np(raw_s, np, sample_rate)

    for idx, item in enumerate(job_items):
        pct = 20 + ((idx / max(1, total_p)) * 74)
        kind = item.get("kind", "mm")
        boundary = item.get("boundary", "sent")

        if kind == "wav":
            wav_p = Path(item["path"])
            label = item.get("label", wav_p.name)
            emit(pct, f"Blending Apple Built-in Voice · Segment {idx + 1}/{total_p}", label[:64])
            if wav_p.exists():
                clip = read_wav_as_float32(wav_p, np, sample_rate)
                if clip.size > 200:
                    audio_parts.append(clip)
                    p_sec = float(item.get("pause", pause_seconds(boundary)))
                    if p_sec > 0.01:
                        audio_parts.append(np.zeros(int(sample_rate * p_sec), dtype=np.float32))
        else:
            phrase = item.get("text", "").strip()
            if not phrase:
                continue
            emit(pct, f"Synthesizing ရွှန်း ({voice_id}) · Segment {idx + 1}/{total_p}", phrase[:64])
            clip = synth_mm_segment(phrase)
            if clip is not None:
                audio_parts.append(clip)
                p_sec = float(item.get("pause", pause_seconds(boundary)))
                if p_sec > 0.01:
                    audio_parts.append(np.zeros(int(sample_rate * p_sec), dtype=np.float32))

    if not audio_parts:
        emit(0, "error", "Produced empty audio", error="Produced empty audio")
        sys.exit(5)

    merged = np.clip(np.concatenate(audio_parts), -1.0, 1.0)
    duration_sec = round(merged.size / sample_rate, 1)
    out_path = str(args.out)
    wav_tmp = out_path if out_path.lower().endswith(".wav") else out_path + ".wav"
    with wave.open(wav_tmp, "wb") as wf:
        wf.setparams((1, 2, sample_rate, 0, "NONE", "not compressed"))
        wf.writeframes((merged * 32767).astype("<i2").tobytes())

    if wav_tmp != out_path:
        emit(96, "Encoding MP3 via ffmpeg...", f"{duration_sec}s")
        ffmpeg_bin = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
        if os.path.exists(ffmpeg_bin):
            subprocess.run(
                [ffmpeg_bin, "-y", "-i", wav_tmp, "-ac", "1", "-ar", str(sample_rate), "-codec:a", "libmp3lame", "-b:a", "48k", out_path],
                check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            )
            os.remove(wav_tmp)
        else:
            out_path = wav_tmp

    emit(100, f"Speech Audio Ready ✓", f"{duration_sec}s total", ok=True, out=out_path, duration=duration_sec)


if __name__ == "__main__":
    main()

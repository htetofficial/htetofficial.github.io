#!/usr/bin/env python3
"""
Standalone Built-in Nara Mini v1 Speech Synthesizer for Htet Studio Native macOS App.
Supports bundled Resources/nara-mini-v1, ~/HtetStudioLocal/ai/tts/nara-mini-v1,
and ~/Library/Application Support/HtetStudio/nara-mini-v1.
Streams JSON progress lines on stdout so SwiftUI renders smooth real-time progress.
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


def split_tts_segments(text, max_chars=145):
    clean = re.sub(r"<[^>]+>", " ", str(text or ""))
    clean = re.sub(r"\s+", " ", clean).strip()
    if not clean:
        return []
    parts = re.split(r"(?<=[။.!?])\s+", clean)
    out = []
    for p in parts:
        p = p.strip()
        if not p:
            continue
        while len(p) > max_chars:
            cut = p.rfind(" ", 0, max_chars)
            if cut < 40:
                cut = max_chars
            out.append(p[:cut].strip())
            p = p[cut:].strip()
        if p:
            out.append(p)
    return out


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model-dir", required=True)
    parser.add_argument("--voice", default="shoon")
    parser.add_argument("--text-file", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--rate", type=float, default=1.0)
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

    text = Path(args.text_file).read_text(encoding="utf-8").strip()
    if not text:
        emit(0, "error", "Input text is empty", error="Input text is empty")
        sys.exit(4)

    emit(5, f"Loading Nara Mini v1 ({voice_id}) G2P & Lexicon...", str(model_dir))
    if str(model_dir) not in sys.path:
        sys.path.insert(0, str(model_dir))

    import frontend.g2p_my as g2p_module
    from frontend.my_numbers import verbalize
    from frontend.nara_frontend import phonemize, prepare_names

    g2p_module._LATIN_RUN = re.compile(r"[A-Za-zæðθŋʒɐ-ʯᵻˈˌː]+(?:'[A-Za-zæðθŋʒɐ-ʯᵻˈˌː]+)?")
    en_ipa_map = {
        "the": "ðə", "and": "ænd", "of": "ʌv", "to": "tuː", "in": "ɪn", "is": "ɪz",
        "for": "fɔːɹ", "with": "wɪð", "feminism": "ˈfɛmɪnɪzəm", "gender": "ˈdʒɛndəɹ",
        "myanmar": "ˈmjɑːnmɑːɹ", "htet": "tɛt", "nara": "ˈnɑɹə", "ai": "ˌeɪ ˈaɪ",
    }
    latin_re = re.compile(r"[A-Za-z]")
    latin_run_re = re.compile(r"[A-Za-z][A-Za-z'\-. ]*[A-Za-z]|[A-Za-z]")
    en_rules = [
        ("tion", "ʃən"), ("sion", "ʒən"), ("igh", "aɪ"), ("ch", "tʃ"), ("sh", "ʃ"),
        ("th", "θ"), ("ph", "f"), ("ng", "ŋ"), ("ee", "iː"), ("oo", "uː"), ("ai", "eɪ"),
    ]
    en_map = {
        "a": "æ", "b": "b", "c": "k", "d": "d", "e": "ɛ", "f": "f", "g": "ɡ", "h": "h",
        "i": "ɪ", "j": "dʒ", "k": "k", "l": "l", "m": "m", "n": "n", "o": "ɑ", "p": "p",
        "q": "k", "r": "ɹ", "s": "s", "t": "t", "u": "ʌ", "v": "v", "w": "w", "x": "ks",
        "y": "j", "z": "z",
    }

    def en_word_ipa(w):
        cl = re.sub(r"[^a-z]", "", w.lower())
        if not cl:
            return ""
        if cl in en_ipa_map:
            return en_ipa_map[cl]
        out_p, idx_w = [], 0
        while idx_w < len(cl):
            hit = False
            for g, p in en_rules:
                if cl.startswith(g, idx_w):
                    out_p.append(p)
                    idx_w += len(g)
                    hit = True
                    break
            if hit:
                continue
            out_p.append(en_map.get(cl[idx_w], ""))
            idx_w += 1
        return "".join(out_p)

    def en_to_tokens(txt):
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

    emit(18, f"Initializing ONNX Neural Engine ({voice_id})...", "CPUExecutionProvider")
    meta = json.loads((voice_folder / "voice.json").read_text(encoding="utf-8"))
    vocab = meta["vocab"]
    centers = np.asarray(meta["centers"])
    styles = meta["styles"]

    so = ort.SessionOptions()
    so.intra_op_num_threads = max(2, min(6, os.cpu_count() or 4))
    so.inter_op_num_threads = 1
    encoder = ort.InferenceSession(str(voice_folder / "encoder.onnx"), so, providers=["CPUExecutionProvider"])
    decoder = ort.InferenceSession(str(voice_folder / "decoder.onnx"), so, providers=["CPUExecutionProvider"])

    phrases = split_tts_segments(verbalize(text), max_chars=140)
    total_p = len(phrases)
    sample_rate = 24000
    rate = max(0.6, min(1.8, float(args.rate or 1.0)))
    audio_parts = []

    for idx, phrase in enumerate(phrases):
        pct = 25 + ((idx / max(1, total_p)) * 68)
        emit(pct, f"Synthesizing ရွှန်း ({voice_id}) · Segment {idx + 1}/{total_p}", phrase[:60])
        chars = phonemize(en_to_tokens(prepare_names(phrase)))
        tokens = [vocab[c] for c in chars if c in vocab][:506]
        if not tokens:
            continue
        s_idx = int(np.argmin(np.abs(centers - len(tokens))))
        style = np.asarray([styles[s_idx]], dtype=np.float32)
        durations, prosody, encoded_text = encoder.run(
            ["durations", "prosody", "text"],
            {"tokens": np.asarray([[0, *tokens, 0]], dtype=np.int64), "style": style},
        )
        durs = np.maximum(1, np.rint(durations[0] / rate).astype(np.int64))
        if durs.sum() < 1 or durs.sum() > 20000:
            continue
        raw_s = decoder.run(
            None,
            {
                "prosody": np.repeat(prosody, durs, axis=2),
                "text": np.repeat(encoded_text, durs, axis=2),
                "style": style,
            },
        )[0].reshape(-1)
        if raw_s.size < 1200 or not np.isfinite(raw_s).all():
            continue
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
        audio_parts.append(clipped)
        pause_sec = 0.36 if phrase.endswith(("။", ".", "!", "?")) else 0.18
        audio_parts.append(np.zeros(int(sample_rate * pause_sec), dtype=np.float32))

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

    emit(100, f"Nara Mini v1 ({voice_id}) Ready ✓", f"{duration_sec}s audio", ok=True, out=out_path, duration=duration_sec)


if __name__ == "__main__":
    main()

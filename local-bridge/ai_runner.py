#!/usr/bin/env python3
"""
Htet Studio Local AI Runner (MacBook ~/HtetStudioLocal/bridge/ai_runner.py)
Handles Female TTS synthesis, ASR transcription (Raj-0.6B), Myanmar Style S2W/W2S,
and Local HuggingFace Model/Package installation & clean removal inside isolated venv.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys

ROOT = os.environ.get("HTET_LOCAL_DIR", os.path.expanduser("~/HtetStudioLocal"))
HF_CACHE = os.path.join(ROOT, "ai", "hf-cache")
os.environ.setdefault("HF_HOME", HF_CACHE)


def emit_progress(pct, phase, detail=""):
    print("PROGRESS:" + json.dumps({
        "type": "progress",
        "pct": round(float(pct), 1),
        "phase": str(phase),
        "detail": str(detail or "")
    }, ensure_ascii=False), flush=True)


def split_tts_segments(text, max_chars=420):
    import re
    raw_parts = re.split(r'(?<=[။\.!\?\n])\s*', text.strip())
    segments = []
    cur = ""
    for part in raw_parts:
        p = part.strip()
        if not p:
            continue
        if cur and len(cur) + len(p) + 1 > max_chars:
            segments.append(cur)
            cur = p
        else:
            cur = f"{cur} {p}".strip() if cur else p
    if cur:
        segments.append(cur)
    return segments or [text.strip()]


def concat_audio_segments(seg_paths, out_path, fmt):
    import tempfile
    if len(seg_paths) == 1 and os.path.splitext(seg_paths[0])[1].lower() == os.path.splitext(out_path)[1].lower():
        shutil.move(seg_paths[0], out_path)
        return
    with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8") as lst:
        for p in seg_paths:
            escaped = p.replace("'", "'\\''")
            lst.write(f"file '{escaped}'\n")
        list_path = lst.name
    try:
        ffmpeg_bin = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
        if not os.path.exists(ffmpeg_bin):
            raise RuntimeError("ffmpeg not found on MacBook — click Setup Local Tools in Web Studio.")
        cmd = [ffmpeg_bin, "-y", "-f", "concat", "-safe", "0", "-i", list_path]
        if fmt == "mp3":
            cmd += ["-c:a", "libmp3lame", "-q:a", "3", out_path]
        else:
            cmd += ["-ar", "24000", "-ac", "1", out_path]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    finally:
        if os.path.exists(list_path):
            os.remove(list_path)
        for p in seg_paths:
            if os.path.exists(p):
                os.remove(p)


def cmd_tts(args):
    text = args.text.strip()
    if not text:
        raise ValueError("Empty input text")

    engine = args.engine
    voice = args.voice
    out_path = args.out
    rate = float(args.rate or 1.0)
    fmt = "wav" if out_path.lower().endswith(".wav") else "mp3"
    segments = split_tts_segments(text, 420)
    total_segs = len(segments)

    if engine in ("nara-mini-v1", "nara-browser"):
        import math
        import re
        import wave
        import numpy as np
        import onnxruntime as ort
        from pathlib import Path

        voice_id = (voice or "shoon").strip().lower()
        if voice_id not in ("shoon", "htet-myat", "thazin", "ko-banyar"):
            voice_id = "shoon"
        model_dir = Path(ROOT) / "ai" / "tts" / "nara-mini-v1"
        voice_folder = model_dir / "onnx" / voice_id
        if not (voice_folder / "encoder.onnx").exists() or not (model_dir / "frontend" / "nara_frontend.py").exists():
            from huggingface_hub import snapshot_download
            emit_progress(12, f"Downloading Nara Mini v1 ({voice_id}) into ~/HtetStudioLocal...", "YeeNyunn/nara-mini-v1")
            snapshot_download(
                repo_id="YeeNyunn/nara-mini-v1",
                local_dir=str(model_dir),
                allow_patterns=["frontend/**", "config.json", "inference_config.json", f"onnx/{voice_id}/**"]
            )

        if str(model_dir) not in sys.path:
            sys.path.insert(0, str(model_dir))
        import frontend.g2p_my as g2p_module
        from frontend.my_numbers import verbalize
        from frontend.nara_frontend import phonemize, prepare_names

        g2p_module._LATIN_RUN = re.compile(r"[A-Za-zæðθŋʒɐ-ʯᵻˈˌː]+(?:'[A-Za-zæðθŋʒɐ-ʯᵻˈˌː]+)?")
        en_ipa_map = {
            'the': 'ðə', 'and': 'ænd', 'of': 'ʌv', 'to': 'tuː', 'in': 'ɪn', 'is': 'ɪz', 'it': 'ɪt',
            'for': 'fɔːɹ', 'that': 'ðæt', 'with': 'wɪð', 'as': 'æz', 'on': 'ɑn', 'are': 'ɑːɹ', 'be': 'biː',
            'feminism': 'ˈfɛmɪnɪzəm', 'feminist': 'ˈfɛmɪnɪst', 'femininity': 'ˌfɛmɪˈnɪnəti',
            'gender': 'ˈdʒɛndəɹ', 'democracy': 'dɪˈmɑkɹəsi', 'federal': 'ˈfɛdəɹəl',
            'myanmar': 'ˈmjɑːnmɑːɹ', 'htet': 'tɛt', 'nara': 'ˈnɑɹə', 'ai': 'ˌeɪ ˈaɪ',
            'media': 'ˈmiːdiə', 'article': 'ˈɑːɹtɪkəl', 'research': 'ɹɪˈsɜːɹtʃ',
        }
        latin_re = re.compile(r'[A-Za-z]')
        latin_run_re = re.compile(r"[A-Za-z][A-Za-z'\-. ]*[A-Za-z]|[A-Za-z]")
        letter_ipa = {c: p for c, p in zip("abcdefghijklmnopqrstuvwxyz", [
            'eɪ','biː','siː','diː','iː','ɛf','dʒiː','eɪtʃ','aɪ','dʒeɪ','keɪ','ɛl','ɛm',
            'ɛn','oʊ','piː','kjuː','ɑːɹ','ɛs','tiː','juː','viː','ˈdʌbəljuː','ɛks','waɪ','ziː'
        ])}
        en_rules = [
            ('tion', 'ʃən'), ('sion', 'ʒən'), ('igh', 'aɪ'), ('tch', 'tʃ'), ('dge', 'dʒ'),
            ('ch', 'tʃ'), ('sh', 'ʃ'), ('th', 'θ'), ('ph', 'f'), ('ng', 'ŋ'), ('ck', 'k'),
            ('ee', 'iː'), ('ea', 'iː'), ('oo', 'uː'), ('ou', 'aʊ'), ('ow', 'oʊ'), ('ai', 'eɪ'),
            ('ay', 'eɪ'), ('er', 'əɹ'), ('ar', 'ɑːɹ'), ('or', 'ɔːɹ'),
        ]
        en_map = {'a':'æ','b':'b','c':'k','d':'d','e':'ɛ','f':'f','g':'ɡ','h':'h','i':'ɪ','j':'dʒ','k':'k','l':'l','m':'m','n':'n','o':'ɑ','p':'p','q':'k','r':'ɹ','s':'s','t':'t','u':'ʌ','v':'v','w':'w','x':'ks','y':'j','z':'z'}

        def en_word_ipa(w):
            cl = re.sub(r"[^a-z]", "", w.lower())
            if not cl:
                return ""
            if cl in en_ipa_map:
                return en_ipa_map[cl]
            if w.isupper() and 2 <= len(cl) <= 5:
                return " ".join(letter_ipa.get(c, c) for c in cl)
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
                if cl[idx_w] == 'e' and idx_w == len(cl) - 1 and len(cl) > 2:
                    idx_w += 1
                    continue
                out_p.append(en_map.get(cl[idx_w], ''))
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

        emit_progress(52, f"Loading Nara Mini v1 ({voice_id}) ONNX engine on MacBook...", "CPU Multi-Thread")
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
        audio_parts = []
        for idx, phrase in enumerate(phrases):
            pct = 55 + ((idx / max(1, total_p)) * 37)
            emit_progress(pct, f"Nara Mini v1 ({voice_id}): Synthesizing phrase {idx + 1}/{total_p}...", phrase[:52])
            chars = phonemize(en_to_tokens(prepare_names(phrase)))
            tokens = [vocab[c] for c in chars if c in vocab][:506]
            if not tokens:
                continue
            s_idx = int(np.argmin(np.abs(centers - len(tokens))))
            style = np.asarray([styles[s_idx]], dtype=np.float32)
            durations, prosody, encoded_text = encoder.run(
                ["durations", "prosody", "text"],
                {"tokens": np.asarray([[0, *tokens, 0]], dtype=np.int64), "style": style}
            )
            durs = np.maximum(1, np.rint(durations[0] / rate).astype(np.int64))
            if durs.sum() < 1 or durs.sum() > 20000:
                continue
            raw_s = decoder.run(None, {
                "prosody": np.repeat(prosody, durs, axis=2),
                "text": np.repeat(encoded_text, durs, axis=2),
                "style": style,
            })[0].reshape(-1)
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
            pause_sec = 0.38 if phrase.endswith(("။", ".", "!", "?")) else 0.20
            audio_parts.append(np.zeros(int(sample_rate * pause_sec), dtype=np.float32))

        if not audio_parts:
            raise RuntimeError("Nara Mini v1 produced empty audio — check text input.")

        merged = np.clip(np.concatenate(audio_parts), -1.0, 1.0)
        emit_progress(94, f"Encoding compact {fmt.upper()} (48k mono) via ffmpeg...", f"{round(merged.size / sample_rate, 1)}s audio")
        wav_tmp = out_path if out_path.endswith(".wav") else out_path + ".wav"
        with wave.open(wav_tmp, "wb") as wf:
            wf.setparams((1, 2, sample_rate, 0, "NONE", "not compressed"))
            wf.writeframes((merged * 32767).astype("<i2").tobytes())
        if wav_tmp != out_path:
            ffmpeg_bin = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
            if not os.path.exists(ffmpeg_bin):
                raise RuntimeError("ffmpeg not found on MacBook — click 1-Click Setup in Local+AI tab.")
            subprocess.run([ffmpeg_bin, "-y", "-i", wav_tmp, "-ac", "1", "-ar", str(sample_rate), "-codec:a", "libmp3lame", "-b:a", "48k", out_path], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            os.remove(wav_tmp)
        emit_progress(100, f"Nara Mini v1 ({voice_id}) Audio Ready ✓", out_path)
        return {"ok": True, "engine": "nara-mini-v1", "voice": voice_id, "out": out_path}

    if engine == "edge-tts":
        import asyncio
        import tempfile
        import edge_tts

        rate_pct = int(round((rate - 1.0) * 100))
        rate_str = f"{rate_pct:+d}%"

        async def _run_all():
            tmp_files = []
            for idx, seg in enumerate(segments):
                pct = 20 + ((idx / total_segs) * 70)
                emit_progress(pct, f"Edge Neural ({voice}): Synthesizing part {idx + 1}/{total_segs}...", f"{int(pct)}%")
                tmp_mp3 = os.path.join(tempfile.gettempdir(), f"htet-edge-{os.getpid()}-{idx}.mp3")
                comm = edge_tts.Communicate(seg, voice or "my-MM-NilarNeural", rate=rate_str)
                await comm.save(tmp_mp3)
                tmp_files.append(tmp_mp3)
            emit_progress(92, f"Finalizing {fmt.upper()} audio file...", "ffmpeg")
            concat_audio_segments(tmp_files, out_path, fmt)

        asyncio.run(_run_all())
        emit_progress(100, "Completed ✓", out_path)
        return {"ok": True, "engine": "edge-tts", "voice": voice, "out": out_path}

    if engine == "kokoro":
        from kokoro import KPipeline
        import numpy as np
        import soundfile as sf

        emit_progress(22, "Loading Kokoro 82M model pipeline...", voice or "af_bella")
        lang_code = "b" if str(voice or "").startswith("bf_") else "a"
        pipe = KPipeline(lang_code=lang_code)
        chunks = []
        for idx, seg in enumerate(segments):
            pct = 28 + ((idx / total_segs) * 62)
            emit_progress(pct, f"Kokoro 82M: Synthesizing part {idx + 1}/{total_segs}...", voice or "af_bella")
            for _, _, audio in pipe(seg, voice=voice or "af_bella", speed=rate):
                chunks.append(audio)
        if not chunks:
            raise RuntimeError("Kokoro returned no audio frames")
        merged = np.concatenate(chunks)
        emit_progress(92, f"Encoding {fmt.upper()} audio...", "24kHz")
        wav_tmp = out_path if out_path.endswith(".wav") else out_path + ".wav"
        sf.write(wav_tmp, merged, 24000)
        if wav_tmp != out_path:
            ffmpeg_bin = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
            subprocess.run([ffmpeg_bin, "-y", "-i", wav_tmp, "-c:a", "libmp3lame", "-q:a", "3", out_path], check=True)
            os.remove(wav_tmp)
        emit_progress(100, "Completed ✓", out_path)
        return {"ok": True, "engine": "kokoro", "voice": voice or "af_bella", "out": out_path}

    if engine == "kitten-tts":
        from kittentts import KittenTTS
        import numpy as np
        import soundfile as sf

        model_id = args.model_id or "KittenML/kitten-tts-nano-0.8-int8"
        emit_progress(22, "Loading KittenTTS model weights...", model_id)
        m = KittenTTS(model_id)
        chunks = []
        for idx, seg in enumerate(segments):
            pct = 30 + ((idx / total_segs) * 60)
            emit_progress(pct, f"KittenTTS ({voice or 'Luna'}): Synthesizing part {idx + 1}/{total_segs}...")
            chunks.append(m.generate(seg, voice=voice or "Luna"))
        merged = np.concatenate(chunks) if len(chunks) > 1 else chunks[0]
        emit_progress(92, f"Encoding {fmt.upper()} audio...", "24kHz")
        wav_tmp = out_path if out_path.endswith(".wav") else out_path + ".wav"
        sf.write(wav_tmp, merged, 24000)
        if wav_tmp != out_path:
            ffmpeg_bin = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
            subprocess.run([ffmpeg_bin, "-y", "-i", wav_tmp, "-c:a", "libmp3lame", "-q:a", "3", out_path], check=True)
            os.remove(wav_tmp)
        emit_progress(100, "Completed ✓", out_path)
        return {"ok": True, "engine": "kitten-tts", "voice": voice or "Luna", "out": out_path}

    if engine in ("howard-0.6b", "f5-myanmar-tts", "myanmar-tts", "omnivoice", "voxcpm2"):
        raise RuntimeError(
            f"NEEDS_NATIVE_ENGINE:{engine}: ဤ Experimental Model သည် Python inference runtime သီးသန့် လိုအပ်ပါသည်။ ချက်ချင်း Burmese/English အသံဖိုင်ထုတ်ရန် 'Nara Mini v1 (Shoon / Htet Myat)' သို့မဟုတ် 'Edge Neural (Nilar)' ကို အသုံးပြုပါ။"
        )

    raise ValueError(f"Unsupported Python TTS engine: {engine}")


def cmd_style_or_translate(args):
    task = args.task
    text = args.text.strip()
    if not text:
        raise ValueError("Empty input text")

    if task in ("s2w", "w2s"):
        from transformers import AutoTokenizer, AutoModelForSeq2SeqLM

        repo = "DatarrX/myX-TransStyle-S2W" if task == "s2w" else "DatarrX/myX-TransStyle-W2S"
        tok = AutoTokenizer.from_pretrained(repo)
        mod = AutoModelForSeq2SeqLM.from_pretrained(repo)
        inp = tok(text[:1024], return_tensors="pt")
        out = mod.generate(**inp, max_new_tokens=512)
        res = tok.decode(out[0], skip_special_tokens=True)
        return {"ok": True, "model": repo, "output": res}

    if task == "style-classify":
        from transformers import pipeline

        clf = pipeline("text-classification", model="DatarrX/myX-StyleClassifier")
        out = clf(text[:512])
        return {"ok": True, "model": "DatarrX/myX-StyleClassifier", "output": out}

    if task in ("m2m100", "nllb200"):
        import ctranslate2
        import transformers
        from huggingface_hub import snapshot_download

        repo = "mydubber-org/m2m100-418M-ct2-int8" if task == "m2m100" else "JustFrederik/nllb-200-distilled-600M-ct2-int8"
        mpath = snapshot_download(repo_id=repo)
        src_lang = args.src or "my"
        tgt_lang = args.tgt or "en"
        tok_id = "facebook/m2m100_418M" if task == "m2m100" else "facebook/nllb-200-distilled-600M"
        tok = transformers.AutoTokenizer.from_pretrained(tok_id, src_lang=src_lang)
        translator = ctranslate2.Translator(mpath)
        source = tok.convert_ids_to_tokens(tok.encode(text[:1500]))
        results = translator.translate_batch([source], target_prefix=[[tgt_lang if task == "nllb200" else f"__{tgt_lang}__"]])
        target = results[0].hypotheses[0][1:]
        decoded = tok.decode(tok.convert_tokens_to_ids(target), skip_special_tokens=True)
        return {"ok": True, "model": repo, "output": decoded}

    raise ValueError(f"Unsupported task: {task}")


def cmd_asr(args):
    # Raj-0.6B or MLX Whisper local transcription
    audio_path = args.audio
    if not os.path.exists(audio_path):
        raise FileNotFoundError(audio_path)
    from huggingface_hub import snapshot_download
    repo = args.model_id or "aungzaythant/Raj-0.6B"
    local_dir = snapshot_download(repo_id=repo, local_dir=os.path.join(ROOT, "ai", "models", "Raj-0.6B"))
    try:
        import mlx_whisper
        res = mlx_whisper.transcribe(audio_path, path_or_hf_repo=local_dir)
        return {"ok": True, "model": repo, "text": res.get("text", "").strip()}
    except ImportError:
        from transformers import pipeline
        asr = pipeline("automatic-speech-recognition", model=local_dir)
        res = asr(audio_path)
        return {"ok": True, "model": repo, "text": res.get("text", "").strip()}


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)

    pt = sub.add_parser("tts")
    pt.add_argument("--engine", required=True)
    pt.add_argument("--voice", default="")
    pt.add_argument("--model-id", default="")
    pt.add_argument("--rate", default="1.0")
    pt.add_argument("--text", default="")
    pt.add_argument("--text-file", default="")
    pt.add_argument("--out", required=True)

    pl = sub.add_parser("translate")
    pl.add_argument("--task", required=True)
    pl.add_argument("--text", required=True)
    pl.add_argument("--src", default="my")
    pl.add_argument("--tgt", default="en")

    pa = sub.add_parser("asr")
    pa.add_argument("--audio", required=True)
    pa.add_argument("--model-id", default="aungzaythant/Raj-0.6B")

    args = p.parse_args()
    try:
        if args.cmd == "tts":
            if not args.text and args.text_file and os.path.exists(args.text_file):
                with open(args.text_file, "r", encoding="utf-8") as fh:
                    args.text = fh.read()
            out = cmd_tts(args)
        elif args.cmd == "translate":
            out = cmd_style_or_translate(args)
        elif args.cmd == "asr":
            out = cmd_asr(args)
        else:
            out = {"ok": False, "error": "Unknown command"}
        print(json.dumps(out, ensure_ascii=False))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        sys.exit(1)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""
Htet Studio Local AI Runner (MacBook ~/HtetStudioLocal/bridge/ai_runner.py)
Handles Female TTS synthesis, ASR transcription (Raj-0.6B), Myanmar Style S2W/W2S,
and Local HuggingFace Model/Package installation & clean removal inside isolated venv.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys

ROOT = os.environ.get("HTET_LOCAL_DIR", os.path.expanduser("~/HtetStudioLocal"))
HF_CACHE = os.path.join(ROOT, "ai", "hf-cache")
os.environ.setdefault("HF_HOME", HF_CACHE)


def ensure_writable_temp():
    import tempfile
    free_mb = shutil.disk_usage(ROOT if os.path.exists(ROOT) else "/").free / (1024 * 1024)
    if free_mb < 300:
        raise RuntimeError(f"MacBook Disk Space Critically Low ({free_mb:.0f} MB free). Please free up at least 1-2 GB (e.g. Downloads/Trash) so AI models and temp audio files can run.")
    try:
        tempfile.gettempdir()
    except Exception:
        fallback_tmp = os.path.join(ROOT, ".tmp")
        os.makedirs(fallback_tmp, exist_ok=True)
        os.environ["TMPDIR"] = fallback_tmp
        tempfile.tempdir = fallback_tmp


def emit_progress(pct, phase, detail=""):
    print("PROGRESS:" + json.dumps({
        "type": "progress",
        "pct": round(float(pct), 1),
        "phase": str(phase),
        "detail": str(detail or "")
    }, ensure_ascii=False), flush=True)


def split_tts_segments(text, max_chars=420):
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
        import numpy as np
        import soundfile as sf
        import torch
        from pathlib import Path
        from huggingface_hub import hf_hub_download, snapshot_download

        ref_audio_arg = str(getattr(args, "ref_audio", "") or "").strip()
        ref_text_arg = str(getattr(args, "ref_text", "") or "").strip()
        style_arg = str(getattr(args, "style", "") or "").strip()
        device = "mps" if torch.backends.mps.is_available() else "cpu"

        def _prep_ref_wav(raw_path):
            if not raw_path or not os.path.exists(raw_path):
                return ""
            if raw_path.lower().endswith(".wav"):
                return raw_path
            ffmpeg_bin = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
            wav_conv = os.path.join(os.path.dirname(out_path), f"_ref_{os.getpid()}.wav")
            subprocess.run([ffmpeg_bin, "-y", "-i", raw_path, "-ar", "24000", "-ac", "1", wav_conv], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return wav_conv

        def _save_np_audio(samples_np, sr):
            arr = np.asarray(samples_np, dtype=np.float32).reshape(-1)
            if arr.size == 0:
                raise RuntimeError(f"{engine} produced empty audio")
            arr = np.clip(arr, -1.0, 1.0)
            emit_progress(92, f"Encoding {fmt.upper()} audio ({sr}Hz)...", engine)
            wav_tmp = out_path if out_path.endswith(".wav") else out_path + ".wav"
            sf.write(wav_tmp, arr, sr)
            if wav_tmp != out_path:
                ffmpeg_bin = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
                if not os.path.exists(ffmpeg_bin):
                    raise RuntimeError("ffmpeg not found on MacBook — click 1-Click Setup in Local+AI tab.")
                subprocess.run([ffmpeg_bin, "-y", "-i", wav_tmp, "-ac", "1", "-ar", str(sr), "-c:a", "libmp3lame", "-q:a", "3", out_path], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                os.remove(wav_tmp)

        tmp_ref_conv = _prep_ref_wav(ref_audio_arg) if ref_audio_arg else ""
        ref_wav_final = tmp_ref_conv or ref_audio_arg
        try:
            if engine == "howard-0.6b":
                from qwen_tts import Qwen3TTSModel
                local_dir = Path(ROOT) / "ai" / "tts" / "howard-0.6b"
                emit_progress(24, "Preparing Howard 0.6B (aungzaythant/Howard-0.6B) weights...", str(local_dir))
                snapshot_download(
                    repo_id=args.model_id or "aungzaythant/Howard-0.6B",
                    local_dir=str(local_dir),
                    ignore_patterns=["*.gguf", "*.mp4", "mlx/*"]
                )
                if not ref_wav_final or not os.path.exists(ref_wav_final):
                    default_ref = local_dir / "assets" / "voice-reference.wav"
                    if default_ref.exists():
                        ref_wav_final = str(default_ref)
                        if not ref_text_arg:
                            ref_text_arg = "မြန်မာဘာသာစကားအတွက် AI အသံပလက်ဖောင်းဖြစ်ပါတယ်။ စိတ်ချစွာအသုံးပြုနိုင်ပါတယ်။"
                emit_progress(45, f"Loading Howard 0.6B Qwen3-TTS on {device.upper()}...", "0.6B")
                dtype = torch.float16 if device == "mps" else torch.float32
                model = Qwen3TTSModel.from_pretrained(str(local_dir), device_map=device, dtype=dtype)
                segs = split_tts_segments(text, max_chars=240)
                clone_prompt = model.create_voice_clone_prompt(
                    ref_audio=ref_wav_final,
                    ref_text=ref_text_arg or None,
                    x_vector_only_mode=not bool(ref_text_arg)
                )
                all_wavs = []
                out_sr = 24000
                for idx, seg in enumerate(segs):
                    pct = 55 + ((idx / max(1, len(segs))) * 35)
                    emit_progress(pct, f"Howard 0.6B: Synthesizing part {idx + 1}/{len(segs)}...", seg[:48])
                    wavs, out_sr = model.generate_voice_clone(text=seg, language="Auto", voice_clone_prompt=clone_prompt)
                    all_wavs.append(np.asarray(wavs[0], dtype=np.float32).reshape(-1))
                _save_np_audio(np.concatenate(all_wavs), out_sr)
                emit_progress(100, "Howard 0.6B Audio Ready ✓", out_path)
                return {"ok": True, "engine": engine, "voice": voice or "howard", "out": out_path}

            if engine == "f5-myanmar-tts":
                from f5_myanmar_tts import MyanmarTTS
                emit_progress(28, "Loading F5 Myanmar TTS v2 (freococo/F5-Myanmar-TTS)...", device.upper())
                tts = MyanmarTTS()
                segs = split_tts_segments(text, max_chars=260)
                seg_paths = []
                for idx, seg in enumerate(segs):
                    pct = 40 + ((idx / max(1, len(segs))) * 50)
                    emit_progress(pct, f"F5 Myanmar TTS: Synthesizing part {idx + 1}/{len(segs)}...", seg[:48])
                    seg_wav = os.path.join(os.path.dirname(out_path), f"_f5_{os.getpid()}_{idx}.wav")
                    kwargs = {"output_file": seg_wav}
                    if ref_wav_final and os.path.exists(ref_wav_final):
                        kwargs["ref_audio"] = ref_wav_final
                        if ref_text_arg:
                            kwargs["ref_text"] = ref_text_arg
                    tts.speak(seg, **kwargs)
                    seg_paths.append(seg_wav)
                emit_progress(92, f"Finalizing {fmt.upper()} audio...", "ffmpeg")
                concat_audio_segments(seg_paths, out_path, fmt)
                emit_progress(100, "F5 Myanmar TTS Audio Ready ✓", out_path)
                return {"ok": True, "engine": engine, "voice": voice or "f5-myanmar", "out": out_path}

            if engine == "myanmar-tts":
                emit_progress(25, "Preparing MyanmarTTS (freococo/MyanmarTTS · 31.6M)...", device.upper())
                repo_dir = Path(ROOT) / "ai" / "tts" / "myanmar-tts"
                snapshot_download(
                    repo_id=args.model_id or "freococo/MyanmarTTS",
                    local_dir=str(repo_dir),
                    allow_patterns=["model_fp16.pt", "vocos.pt", "vocab.txt", "config.json", "api.py", "burmese.py", "samples/sample_0.wav", "*.py"]
                )
                model_pt = str(repo_dir / "model_fp16.pt") if (repo_dir / "model_fp16.pt").exists() else hf_hub_download("freococo/MyanmarTTS", "model_fp16.pt")
                vocos_pt = str(repo_dir / "vocos.pt") if (repo_dir / "vocos.pt").exists() else hf_hub_download("freococo/MyanmarTTS", "vocos.pt")
                if not ref_wav_final or not os.path.exists(ref_wav_final):
                    s0 = repo_dir / "samples" / "sample_0.wav"
                    ref_wav_final = str(s0) if s0.exists() else hf_hub_download("freococo/MyanmarTTS", "samples/sample_0.wav")
                try:
                    from myanmartts.api import StableTTSAPI
                    from myanmartts.text.burmese import burmese_to_ipa2
                except ImportError:
                    if str(repo_dir) not in sys.path:
                        sys.path.insert(0, str(repo_dir))
                    from api import StableTTSAPI
                    from burmese import burmese_to_ipa2
                emit_progress(45, "Loading StableTTS 44.1kHz Burmese model...", device.upper())
                mod = StableTTSAPI(model_pt, vocos_pt, "vocos").to(device)
                mod.g2p_mapping["burmese"] = burmese_to_ipa2
                segs = split_tts_segments(text, max_chars=220)
                parts = []
                for idx, seg in enumerate(segs):
                    pct = 55 + ((idx / max(1, len(segs))) * 35)
                    emit_progress(pct, f"MyanmarTTS: Synthesizing part {idx + 1}/{len(segs)}...", seg[:48])
                    audio_t, _ = mod.inference(seg, ref_wav_final, "burmese", step=24, solver="euler", cfg=3.0, length_scale=1.0 / max(0.6, rate))
                    parts.append(audio_t.squeeze(0).detach().cpu().numpy())
                _save_np_audio(np.concatenate(parts), 44100)
                emit_progress(100, "MyanmarTTS Audio Ready ✓", out_path)
                return {"ok": True, "engine": engine, "voice": voice or "mm-tts-female", "out": out_path}

            if engine == "omnivoice":
                from omnivoice import OmniVoice
                local_dir = Path(ROOT) / "ai" / "tts" / "omnivoice"
                emit_progress(25, "Loading OmniVoice (k2-fsa/OmniVoice · 600+ Languages)...", device.upper())
                if not ((local_dir / "config.json").exists() and any(local_dir.glob("*.safetensors"))):
                    snapshot_download(repo_id=args.model_id or "k2-fsa/OmniVoice", local_dir=str(local_dir))
                dtype = torch.float16 if device == "mps" else torch.float32
                mod = OmniVoice.from_pretrained(str(local_dir), device_map=device, dtype=dtype)
                segs = split_tts_segments(text, max_chars=240)

                valid_omni_en = {
                    "american accent", "australian accent", "british accent", "canadian accent",
                    "child", "chinese accent", "elderly", "female", "high pitch", "indian accent",
                    "japanese accent", "korean accent", "low pitch", "male", "middle-aged",
                    "moderate pitch", "portuguese accent", "russian accent", "teenager",
                    "very high pitch", "very low pitch", "whisper", "young adult",
                }
                alias_map = {
                    "woman": "female", "girl": "female", "man": "male", "boy": "male",
                    "young": "young adult", "middle aged": "middle-aged", "old": "elderly",
                    "teen": "teenager", "moderate": "moderate pitch", "warm": "moderate pitch",
                    "gentle": "moderate pitch", "calm": "moderate pitch", "soft": "whisper",
                    "clear": "moderate pitch", "high": "high pitch", "low": "low pitch",
                    "british": "british accent", "uk": "british accent",
                    "american": "american accent", "us": "american accent",
                    "australian": "australian accent", "canadian": "canadian accent",
                    "indian": "indian accent", "japanese": "japanese accent",
                    "korean": "korean accent", "chinese": "chinese accent",
                    "russian": "russian accent", "portuguese": "portuguese accent",
                }
                tokens = []
                for raw_tok in re.split(r"[,，;]+", style_arg or ""):
                    t = " ".join(raw_tok.strip().lower().split())
                    if not t:
                        continue
                    mapped = valid_omni_en & {t}
                    cand = next(iter(mapped)) if mapped else alias_map.get(t)
                    if not cand:
                        for k_alias, v_alias in alias_map.items():
                            if k_alias in t:
                                cand = v_alias
                                break
                    if cand and cand not in tokens:
                        tokens.append(cand)
                if not tokens:
                    tokens = ["female", "young adult", "moderate pitch"]
                elif "female" not in tokens and "male" not in tokens:
                    tokens.insert(0, "female")
                instruct = ", ".join(tokens)

                parts = []
                for idx, seg in enumerate(segs):
                    pct = 45 + ((idx / max(1, len(segs))) * 45)
                    emit_progress(pct, f"OmniVoice ({instruct}): Synthesizing part {idx + 1}/{len(segs)}...", seg[:48])
                    has_mm = bool(re.search(r"[\u1000-\u109F]", seg))
                    lang_hint = "Burmese" if has_mm else None
                    if ref_wav_final and os.path.exists(ref_wav_final):
                        auds = mod.generate(text=seg, language=lang_hint, ref_audio=ref_wav_final, ref_text=ref_text_arg or None, speed=rate)
                    else:
                        auds = mod.generate(text=seg, language=lang_hint, instruct=instruct, speed=rate)
                    wav_item = auds[0]
                    if hasattr(wav_item, "detach"):
                        wav_item = wav_item.detach().cpu().numpy()
                    parts.append(np.asarray(wav_item, dtype=np.float32).reshape(-1))
                _save_np_audio(np.concatenate(parts), 24000)
                emit_progress(100, "OmniVoice Audio Ready ✓", out_path)
                return {"ok": True, "engine": engine, "voice": voice or "omni-female", "out": out_path}

            if engine == "voxcpm2":
                from voxcpm import VoxCPM
                local_dir = Path(ROOT) / "ai" / "tts" / "voxcpm2"
                emit_progress(25, "Loading VoxCPM2 (openbmb/VoxCPM2 · 48kHz Studio)...", device.upper())
                snapshot_download(repo_id=args.model_id or "openbmb/VoxCPM2", local_dir=str(local_dir))
                mod = VoxCPM.from_pretrained(str(local_dir), load_denoiser=False)
                sr = int(getattr(getattr(mod, "tts_model", None), "sample_rate", 48000) or 48000)
                segs = split_tts_segments(text, max_chars=280)
                parts = []
                style_prefix = f"({style_arg or 'female, warm, gentle narrator voice'}) "
                for idx, seg in enumerate(segs):
                    pct = 45 + ((idx / max(1, len(segs))) * 45)
                    emit_progress(pct, f"VoxCPM2: Synthesizing part {idx + 1}/{len(segs)}...", seg[:48])
                    prompt_str = seg if (ref_wav_final and not style_arg) else f"{style_prefix}{seg}"
                    kw = {"text": prompt_str, "cfg_value": 2.0, "inference_timesteps": 10}
                    if ref_wav_final and os.path.exists(ref_wav_final):
                        kw["reference_wav_path"] = ref_wav_final
                        if ref_text_arg:
                            kw["prompt_wav_path"] = ref_wav_final
                            kw["prompt_text"] = ref_text_arg
                    parts.append(np.asarray(mod.generate(**kw), dtype=np.float32).reshape(-1))
                _save_np_audio(np.concatenate(parts), sr)
                emit_progress(100, "VoxCPM2 Audio Ready ✓", out_path)
                return {"ok": True, "engine": engine, "voice": voice or "vox-female", "out": out_path}
        finally:
            if tmp_ref_conv and os.path.exists(tmp_ref_conv):
                os.remove(tmp_ref_conv)

    raise ValueError(f"Unsupported Python TTS engine: {engine}")


def cmd_style_or_translate(args):
    task = args.task
    text = (args.text or "").strip()
    if not text and getattr(args, "text_file", "") and os.path.exists(args.text_file):
        with open(args.text_file, "r", encoding="utf-8") as fh:
            text = fh.read().strip()
    if not text:
        raise ValueError("Empty input text")

    src_lang = (args.src or "auto").strip()
    tgt_lang = (args.tgt or "auto").strip()
    style = (getattr(args, "style", "") or "formal").strip().lower()
    if style not in ("formal", "spoken"):
        style = "formal"

    has_mm = bool(re.search(r"[\u1000-\u109F]", text))
    if src_lang == "auto":
        src_lang = "my" if has_mm else "en"
    if tgt_lang == "auto":
        tgt_lang = "en" if src_lang == "my" else "my"

    paras = [p.strip() for p in re.split(r"\n+", text) if p.strip()]

    if task in ("s2w", "w2s"):
        from transformers import AutoTokenizer, AutoModelForSeq2SeqLM

        repo = "DatarrX/myX-TransStyle-S2W" if task == "s2w" else "DatarrX/myX-TransStyle-W2S"
        emit_progress(15, f"Loading {repo}...", "Burmese Style Engine")
        tok = AutoTokenizer.from_pretrained(repo)
        mod = AutoModelForSeq2SeqLM.from_pretrained(repo)
        outs = []
        for idx, p in enumerate(paras):
            emit_progress(25 + (idx / max(1, len(paras))) * 70, f"Transforming paragraph {idx + 1}/{len(paras)}...")
            inp = tok(p[:1024], return_tensors="pt")
            out = mod.generate(**inp, max_new_tokens=512)
            outs.append(tok.decode(out[0], skip_special_tokens=True))
        emit_progress(100, "Style Transform Ready ✓")
        return {"ok": True, "model": repo, "output": "\n\n".join(outs)}

    if task == "style-classify":
        from transformers import pipeline

        emit_progress(35, "Analyzing Burmese Formal vs Spoken Register (myX-StyleClassifier)...")
        clf = pipeline("text-classification", model="DatarrX/myX-StyleClassifier")
        out = clf(text[:1024])
        emit_progress(100, "Style Analysis Ready ✓")
        return {"ok": True, "model": "DatarrX/myX-StyleClassifier", "output": out}

    if task in ("mytranslation", "myanmartranslator", "migmt"):
        from transformers import AutoTokenizer, AutoModelForSeq2SeqLM
        import inspect
        import torch

        def _resolve_model_dir(repo_id, sub_dir):
            from huggingface_hub import snapshot_download
            local_dir = os.path.join(ROOT, "ai", "models", sub_dir)
            if os.path.exists(os.path.join(local_dir, "config.json")) and os.path.exists(os.path.join(local_dir, "model.safetensors")):
                return local_dir
            emit_progress(14, f"Downloading {repo_id} into ~/HtetStudioLocal/ai/models/{sub_dir}...", "HuggingFace")
            snapshot_download(
                repo_id=repo_id,
                local_dir=local_dir,
                ignore_patterns=["checkpoint-*", "*.msgpack", "*.h5"]
            )
            return local_dir

        def _load_custom_seq2seq(model_dir):
            from transformers.dynamic_module_utils import get_class_from_dynamic_module
            from safetensors.torch import load_file
            cfg_path = os.path.join(model_dir, "config.json")
            cfg_raw = json.loads(open(cfg_path, "r", encoding="utf-8").read())
            auto_map = cfg_raw.get("auto_map") or {}
            cfg_ref = auto_map.get("AutoConfig")
            mod_ref = auto_map.get("AutoModelForSeq2SeqLM") or auto_map.get("AutoModel")
            if cfg_ref and mod_ref:
                cfg_cls = get_class_from_dynamic_module(cfg_ref, model_dir)
                mod_cls = get_class_from_dynamic_module(mod_ref, model_dir)
                sig_params = set(inspect.signature(cfg_cls.__init__).parameters.keys())
                reserved_dup = ("is_encoder_decoder", "tie_word_embeddings", "bos_token_id", "eos_token_id", "pad_token_id", "unk_token_id")
                clean_kw = {}
                deferred = {}
                for k, v in cfg_raw.items():
                    if k in reserved_dup and k not in sig_params:
                        deferred[k] = v
                    else:
                        clean_kw[k] = v
                cfg = cfg_cls(**clean_kw)
                for k, v in deferred.items():
                    setattr(cfg, k, v)
                cfg._name_or_path = model_dir
                mod = mod_cls(cfg)
                st_single = os.path.join(model_dir, "model.safetensors")
                pt_single = os.path.join(model_dir, "pytorch_model.bin")
                if os.path.exists(st_single):
                    state = load_file(st_single, device="cpu")
                elif os.path.exists(pt_single):
                    state = torch.load(pt_single, map_location="cpu", weights_only=True)
                else:
                    import glob
                    shards = sorted(glob.glob(os.path.join(model_dir, "model-*.safetensors")))
                    if not shards:
                        raise FileNotFoundError(f"Model weights not found in {model_dir}")
                    state = {}
                    for sf in shards:
                        state.update(load_file(sf, device="cpu"))
                mod.load_state_dict(state, strict=False)
                if hasattr(mod, "lm_head") and hasattr(mod, "embed_tokens"):
                    mod.lm_head.weight = mod.embed_tokens.weight
                return mod.float().eval()
            return AutoModelForSeq2SeqLM.from_pretrained(model_dir, trust_remote_code=True).float().eval()

        if task == "mytranslation":
            repo = "freococo/MyTranslation_300M_Base"
            import sentencepiece as spm
            model_dir = _resolve_model_dir(repo, "MyTranslation_300M_Base")
            emit_progress(22, f"Loading {repo} ({src_lang}→{tgt_lang} · {style})...")
            mod = _load_custom_seq2seq(model_dir)
            tok_path = os.path.join(model_dir, "tokenizer.model")
            sp = spm.SentencePieceProcessor()
            sp.load(tok_path)
            direction = "my2en" if src_lang == "my" else "en2my"
            outs = []
            for idx, p in enumerate(paras):
                emit_progress(32 + (idx / max(1, len(paras))) * 62, f"Translating paragraph {idx + 1}/{len(paras)}...")
                segs = split_tts_segments(p, max_chars=420)
                seg_outs = [mod.translate(seg, sp, direction=direction, style=style, num_beams=4, max_new_tokens=384) for seg in segs]
                outs.append(" ".join(x.strip() for x in seg_outs if x and x.strip()))
            emit_progress(100, "Translation Complete ✓")
            return {"ok": True, "model": repo, "src": src_lang, "tgt": tgt_lang, "output": "\n\n".join(outs)}

        if task == "myanmartranslator":
            repo = "freococo/MyanmarTranslator-210M-Pro"
            model_dir = _resolve_model_dir(repo, "MyanmarTranslator-210M-Pro")
            emit_progress(22, f"Loading {repo} ({src_lang}→{tgt_lang})...")
            mod = _load_custom_seq2seq(model_dir)
            tok_path = os.path.join(model_dir, "tokenizer.model")
            direction = "my2en" if src_lang == "my" else "en2my"
            outs = []
            for idx, p in enumerate(paras):
                emit_progress(32 + (idx / max(1, len(paras))) * 62, f"Translating paragraph {idx + 1}/{len(paras)}...")
                segs = split_tts_segments(p, max_chars=420)
                seg_outs = []
                for seg in segs:
                    if hasattr(mod, "translate"):
                        seg_outs.append(mod.translate(seg, direction=direction, tokenizer_path=tok_path, num_beams=4, max_new_tokens=384))
                outs.append(" ".join(x.strip() for x in seg_outs if x and x.strip()))
            emit_progress(100, "Translation Complete ✓")
            return {"ok": True, "model": repo, "src": src_lang, "tgt": tgt_lang, "output": "\n\n".join(outs)}

        if task == "migmt":
            repo = "Ko-Yin-Maung/mig-mt-2.5b-eng-mya"
            emit_progress(18, f"Loading {repo} (English → Burmese)...")
            tok = AutoTokenizer.from_pretrained(repo)
            mod = AutoModelForSeq2SeqLM.from_pretrained(repo).eval()
            outs = []
            for idx, p in enumerate(paras):
                emit_progress(30 + (idx / max(1, len(paras))) * 65, f"Translating paragraph {idx + 1}/{len(paras)}...")
                inp = tok(p[:1024], return_tensors="pt", truncation=True)
                gen = mod.generate(**inp, max_new_tokens=512, num_beams=4)
                outs.append(tok.decode(gen[0], skip_special_tokens=True))
            emit_progress(100, "Translation Complete ✓")
            return {"ok": True, "model": repo, "src": "en", "tgt": "my", "output": "\n\n".join(outs)}

    if task in ("m2m100", "nllb200"):
        import ctranslate2
        import transformers
        from huggingface_hub import snapshot_download

        repo = "mydubber-org/m2m100-418M-ct2-int8" if task == "m2m100" else "JustFrederik/nllb-200-distilled-600M-ct2-int8"
        nllb_map = {"my": "mya_Mymr", "en": "eng_Latn", "shn": "shn_Mymr"}
        s_code = nllb_map.get(src_lang, src_lang) if task == "nllb200" else src_lang
        t_code = nllb_map.get(tgt_lang, tgt_lang) if task == "nllb200" else tgt_lang
        emit_progress(20, f"Loading {repo} ({s_code} → {t_code})...")
        mpath = snapshot_download(repo_id=repo)
        tok_id = "facebook/m2m100_418M" if task == "m2m100" else "facebook/nllb-200-distilled-600M"
        tok = transformers.AutoTokenizer.from_pretrained(tok_id, src_lang=s_code)
        translator = ctranslate2.Translator(mpath)
        prefix = [[t_code if task == "nllb200" else f"__{t_code}__"]]
        outs = []
        for idx, p in enumerate(paras):
            emit_progress(35 + (idx / max(1, len(paras))) * 60, f"Translating paragraph {idx + 1}/{len(paras)}...")
            source = tok.convert_ids_to_tokens(tok.encode(p[:1500]))
            results = translator.translate_batch([source], target_prefix=prefix)
            target = results[0].hypotheses[0][1:]
            outs.append(tok.decode(tok.convert_tokens_to_ids(target), skip_special_tokens=True))
        emit_progress(100, "Translation Complete ✓")
        return {"ok": True, "model": repo, "src": s_code, "tgt": t_code, "output": "\n\n".join(outs)}

    raise ValueError(f"Unsupported task: {task}")


def cmd_embed(args):
    import numpy as np
    from sentence_transformers import SentenceTransformer

    repo = (args.model_id or "DatarrX/myX-Semantic-Light").strip()
    payload = json.loads(open(args.input_json, "r", encoding="utf-8").read())
    query_txt = str(payload.get("query") or "")[:3000]
    docs = payload.get("docs") or []
    emit_progress(20, f"Loading semantic embedding model ({repo})...")
    model = SentenceTransformer(repo)
    emit_progress(55, f"Embedding query & {len(docs)} articles...")
    q_vec = model.encode([query_txt], normalize_embeddings=True)[0]
    doc_texts = [f"{d.get('title','')}\n{d.get('excerpt','')}"[:1200] for d in docs]
    d_vecs = model.encode(doc_texts, normalize_embeddings=True) if doc_texts else []
    scored = []
    for d, v in zip(docs, d_vecs):
        score = float(np.dot(q_vec, v))
        scored.append({"id": d.get("id"), "title": d.get("title"), "kind": d.get("kind", "article"), "score": round(score * 100, 1)})
    scored.sort(key=lambda x: x["score"], reverse=True)
    emit_progress(100, "Semantic Ranking Ready ✓")
    return {"ok": True, "model": repo, "matches": scored[:8]}


def cmd_asr(args):
    audio_path = args.audio
    if not os.path.exists(audio_path):
        raise FileNotFoundError(audio_path)
    from huggingface_hub import snapshot_download
    repo = args.model_id or "aungzaythant/Raj-0.6B"
    ffmpeg_bin = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
    wav16 = audio_path + ".16k.wav"
    if os.path.exists(ffmpeg_bin):
        subprocess.run([ffmpeg_bin, "-y", "-i", audio_path, "-ar", "16000", "-ac", "1", wav16], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        target_audio = wav16
    else:
        target_audio = audio_path
    try:
        local_dir = snapshot_download(repo_id=repo, local_dir=os.path.join(ROOT, "ai", "models", "Raj-0.6B"))
        try:
            import mlx_whisper
            res = mlx_whisper.transcribe(target_audio, path_or_hf_repo=local_dir)
            return {"ok": True, "model": repo, "text": res.get("text", "").strip()}
        except ImportError:
            from transformers import pipeline
            asr = pipeline("automatic-speech-recognition", model=local_dir)
            res = asr(target_audio)
            return {"ok": True, "model": repo, "text": res.get("text", "").strip()}
    finally:
        if os.path.exists(wav16):
            os.remove(wav16)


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
    pt.add_argument("--ref-audio", default="")
    pt.add_argument("--ref-text", default="")
    pt.add_argument("--style", default="")
    pt.add_argument("--out", required=True)

    pl = sub.add_parser("translate")
    pl.add_argument("--task", required=True)
    pl.add_argument("--text", default="")
    pl.add_argument("--text-file", default="")
    pl.add_argument("--src", default="auto")
    pl.add_argument("--tgt", default="auto")
    pl.add_argument("--style", default="formal")

    pe = sub.add_parser("embed")
    pe.add_argument("--model-id", default="DatarrX/myX-Semantic-Light")
    pe.add_argument("--input-json", required=True)

    pa = sub.add_parser("asr")
    pa.add_argument("--audio", required=True)
    pa.add_argument("--model-id", default="aungzaythant/Raj-0.6B")

    args = p.parse_args()
    try:
        ensure_writable_temp()
        if args.cmd == "tts":
            if not args.text and args.text_file and os.path.exists(args.text_file):
                with open(args.text_file, "r", encoding="utf-8") as fh:
                    args.text = fh.read()
            out = cmd_tts(args)
        elif args.cmd == "translate":
            out = cmd_style_or_translate(args)
        elif args.cmd == "embed":
            out = cmd_embed(args)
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

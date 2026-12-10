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

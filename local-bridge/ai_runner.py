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


def cmd_tts(args):
    text = args.text.strip()
    if not text:
        raise ValueError("Empty input text")

    engine = args.engine
    voice = args.voice
    out_path = args.out
    rate = float(args.rate or 1.0)

    if engine == "edge-tts":
        import asyncio
        import edge_tts

        rate_pct = int(round((rate - 1.0) * 100))
        rate_str = f"{rate_pct:+d}%"

        async def _run():
            comm = edge_tts.Communicate(text, voice or "my-MM-NilarNeural", rate=rate_str)
            await comm.save(out_path)

        asyncio.run(_run())
        return {"ok": True, "engine": "edge-tts", "voice": voice, "out": out_path}

    if engine == "kokoro":
        from kokoro import KPipeline
        import numpy as np
        import soundfile as sf

        lang_code = "b" if str(voice or "").startswith("bf_") else "a"
        pipe = KPipeline(lang_code=lang_code)
        chunks = []
        for _, _, audio in pipe(text, voice=voice or "af_bella", speed=rate):
            chunks.append(audio)
        if not chunks:
            raise RuntimeError("Kokoro returned no audio frames")
        merged = np.concatenate(chunks)
        wav_tmp = out_path if out_path.endswith(".wav") else out_path + ".wav"
        sf.write(wav_tmp, merged, 24000)
        if wav_tmp != out_path:
            subprocess.run(["ffmpeg", "-y", "-i", wav_tmp, "-c:a", "libmp3lame", "-q:a", "3", out_path], check=True)
            os.remove(wav_tmp)
        return {"ok": True, "engine": "kokoro", "voice": voice or "af_bella", "out": out_path}

    if engine == "kitten-tts":
        from kittentts import KittenTTS
        import soundfile as sf

        model_id = args.model_id or "KittenML/kitten-tts-nano-0.8-int8"
        m = KittenTTS(model_id)
        audio = m.generate(text, voice=voice or "Luna")
        wav_tmp = out_path if out_path.endswith(".wav") else out_path + ".wav"
        sf.write(wav_tmp, audio, 24000)
        if wav_tmp != out_path:
            subprocess.run(["ffmpeg", "-y", "-i", wav_tmp, "-c:a", "libmp3lame", "-q:a", "3", out_path], check=True)
            os.remove(wav_tmp)
        return {"ok": True, "engine": "kitten-tts", "voice": voice or "Luna", "out": out_path}

    if engine in ("howard-0.6b", "f5-myanmar-tts", "myanmar-tts", "omnivoice", "voxcpm2"):
        # Uses local HuggingFace snapshot/Transformers or MLX pipeline if installed
        from huggingface_hub import snapshot_download
        repo_map = {
            "howard-0.6b": "aungzaythant/Howard-0.6B",
            "f5-myanmar-tts": "freococo/F5-Myanmar-TTS",
            "myanmar-tts": "freococo/MyanmarTTS",
            "omnivoice": "k2-fsa/OmniVoice",
            "voxcpm2": "openbmb/VoxCPM2",
        }
        repo_id = args.model_id or repo_map[engine]
        local_dir = snapshot_download(repo_id=repo_id, local_dir=os.path.join(ROOT, "ai", "tts", engine))
        raise RuntimeError(
            f"Model weights downloaded at {local_dir}. Install model-specific runtime (mlx-audio / f5-tts / qwen-tts) or use Edge Neural (my-MM-NilarNeural), Nara Mini v1, or macOS/Kitten/Kokoro for immediate 1-click MP3 synthesis."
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
    pt.add_argument("--text", required=True)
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

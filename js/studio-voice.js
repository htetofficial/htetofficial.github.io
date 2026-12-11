/**
 * Htet Studio — Female Voice TTS File Generator, Article Audio Attacher,
 * Complete Model Hub (TTS, ASR, Style, Translation, Embeddings, LLMs),
 * Easy Uninstall, and Persistent Preferences / Favorites Memory.
 */
(function (global) {
  'use strict';

  const PREFS_KEY = 'htet_studio_model_prefs_v1';
  const HIDDEN_CUSTOM_KEY = 'htet_studio_custom_catalog_v1';

  const FEMALE_VOICE_PRESETS = [
    // Instant macOS Built-in Female Voices (0 MB, ready right now via Mac Bridge!)
    { id: 'macos-Samantha', engine: 'macos-say', voice: 'Samantha', lang: 'en', gender: 'Female', label: '👩 Samantha · macOS US Female (Instant · 0 MB MP3)', note: 'Built-in Mac offline instant MP3 synthesis', size: '0 MB' },
    { id: 'macos-Karen', engine: 'macos-say', voice: 'Karen', lang: 'en', gender: 'Female', label: '👩 Karen · macOS AU Female (Instant · 0 MB MP3)', note: 'Clear warm English reading voice', size: '0 MB' },
    { id: 'macos-Moira', engine: 'macos-say', voice: 'Moira', lang: 'en', gender: 'Female', label: '👩 Moira · macOS Irish Female (Instant · 0 MB MP3)', note: 'Gentle lyrical English voice', size: '0 MB' },
    { id: 'macos-Flo-UK', engine: 'macos-say', voice: 'Flo (English (UK))', lang: 'en', gender: 'Female', label: '👩 Flo (UK) · macOS British Female (Instant · 0 MB)', note: 'Built-in British English female voice', size: '0 MB' },
    { id: 'macos-Flo-US', engine: 'macos-say', voice: 'Flo (English (US))', lang: 'en', gender: 'Female', label: '👩 Flo (US) · macOS US Female (Instant · 0 MB)', note: 'Built-in US English female voice', size: '0 MB' },

    // Edge Neural Burmese + English Female (Tiny ~2 MB pip package)
    { id: 'edge-nilar', engine: 'edge-tts', voice: 'my-MM-NilarNeural', lang: 'mm', gender: 'Female', label: '🇲🇲 Nilar · Burmese Neural Female (edge-tts)', pip: ['edge-tts'], note: 'Natural Burmese female voice for articles', size: '~2 MB pkg' },
    { id: 'edge-jenny', engine: 'edge-tts', voice: 'en-US-JennyNeural', lang: 'en', gender: 'Female', label: '🇺🇸 Jenny · English US Female (edge-tts)', pip: ['edge-tts'], note: 'Warm expressive US English voice', size: '~2 MB pkg' },
    { id: 'edge-sonia', engine: 'edge-tts', voice: 'en-GB-SoniaNeural', lang: 'en', gender: 'Female', label: '🇬🇧 Sonia · British Female (edge-tts)', pip: ['edge-tts'], note: 'Crisp UK editorial narration voice', size: '~2 MB pkg' },

    // KittenTTS Female Voices (25 MB Nano / 41 MB Micro / 80 MB Mini)
    { id: 'kitten-luna', engine: 'kitten-tts', voice: 'Luna', modelId: 'KittenML/kitten-tts-nano-0.8-int8', lang: 'en', gender: 'Female', label: '🐱 KittenTTS Nano · Luna (Gentle Female · 25 MB)', pip: ['kittentts', 'soundfile'], note: 'Best for long English articles (soft calm tone)', size: '25 MB' },
    { id: 'kitten-bella', engine: 'kitten-tts', voice: 'Bella', modelId: 'KittenML/kitten-tts-nano-0.8-int8', lang: 'en', gender: 'Female', label: '🐱 KittenTTS Nano · Bella (Warm Female · 25 MB)', pip: ['kittentts', 'soundfile'], note: 'Warm emotional English storytelling voice', size: '25 MB' },
    { id: 'kitten-rosie', engine: 'kitten-tts', voice: 'Rosie', modelId: 'KittenML/kitten-tts-nano-0.8-int8', lang: 'en', gender: 'Female', label: '🐱 KittenTTS Nano · Rosie (Cheerful Female · 25 MB)', pip: ['kittentts', 'soundfile'], note: 'Friendly bright narration voice', size: '25 MB' },
    { id: 'kitten-kiki', engine: 'kitten-tts', voice: 'Kiki', modelId: 'KittenML/kitten-tts-nano-0.8-int8', lang: 'en', gender: 'Female', label: '🐱 KittenTTS Nano · Kiki (Lively Female · 25 MB)', pip: ['kittentts', 'soundfile'], note: 'Energetic conversational female voice', size: '25 MB' },

    // Kokoro 82M (92.4 MB 8-bit ONNX)
    { id: 'kokoro-bella', engine: 'kokoro', voice: 'af_bella', lang: 'en', gender: 'Female', label: '🎀 Kokoro 82M · af_bella (US Female · 92.4 MB)', pip: ['kokoro', 'soundfile', 'numpy'], note: 'Natural Kokoro female voice', size: '92.4 MB' },
    { id: 'kokoro-sarah', engine: 'kokoro', voice: 'af_sarah', lang: 'en', gender: 'Female', label: '🎀 Kokoro 82M · af_sarah (US Female · 92.4 MB)', pip: ['kokoro', 'soundfile', 'numpy'], note: 'Clean studio narration female voice', size: '92.4 MB' },
    { id: 'kokoro-emma', engine: 'kokoro', voice: 'bf_emma', lang: 'en', gender: 'Female', label: '🇬🇧 Kokoro 82M · bf_emma (British Female · 92.4 MB)', pip: ['kokoro', 'soundfile', 'numpy'], note: 'Academic UK female voice', size: '92.4 MB' },

    // Burmese Specialized Neural Models
    { id: 'nara-shoon', engine: 'nara-browser', voice: 'shoon', lang: 'mm', gender: 'Female', label: '🇲🇲 Nara Mini v1 · ရွှန်း Shoon (Burmese Female · 181 MB)', note: 'Already integrated in Htet Reader · Export WAV', size: '181 MB' },
    { id: 'nara-htetmyat', engine: 'nara-browser', voice: 'htet-myat', lang: 'mm', gender: 'Female', label: '🇲🇲 Nara Mini v1 · ထက်မြတ် Htet Myat (Burmese Female · 181 MB)', note: 'Already integrated in Htet Reader · Export WAV', size: '181 MB' },
    { id: 'nara-thazin', engine: 'nara-browser', voice: 'thazin', lang: 'mm', gender: 'Female', label: '🇲🇲 Nara Mini v1 · သဇင် Thazin (Burmese Female · 181 MB)', note: 'Already integrated in Htet Reader · Export WAV', size: '181 MB' },
    { id: 'howard-q8', engine: 'howard-0.6b', voice: 'howard-female', modelId: 'aungzaythant/Howard-0.6B', lang: 'mm', gender: 'Female / Clone', label: '🇲🇲 Howard 0.6B Q8_0 (Burmese + Mixed English · Apple Silicon)', pip: ['qwen-tts', 'soundfile', 'numpy', 'torch', 'huggingface_hub'], hfRepo: 'aungzaythant/Howard-0.6B', note: 'Qwen3-TTS fine-tuned for Burmese + English code-switching + Voice Cloning (Q4: 920MB, Q8: 1.28GB)', size: '920 MB–1.28 GB' },
    { id: 'f5-myanmar', engine: 'f5-myanmar-tts', voice: 'f5-mm-female', modelId: 'freococo/F5-Myanmar-TTS', lang: 'mm', gender: 'Female / Clone', label: '🇲🇲 F5 Myanmar TTS (Voice Cloning)', pip: ['f5-myanmar-tts', 'soundfile', 'numpy', 'torch', 'huggingface_hub'], hfRepo: 'freococo/F5-Myanmar-TTS', note: 'Burmese speech & zero-shot female voice cloning', size: '~1.2 GB' },
    { id: 'myanmar-tts', engine: 'myanmar-tts', voice: 'mm-tts-female', modelId: 'freococo/MyanmarTTS', lang: 'mm', gender: 'Female', label: '🇲🇲 MyanmarTTS (31.6M Lightweight)', pip: ['myanmartts', 'soundfile', 'numpy', 'torch', 'huggingface_hub'], hfRepo: 'freococo/MyanmarTTS', note: 'Compact 31.6M param Burmese TTS (44.1kHz)', size: '~125 MB' },
    { id: 'omnivoice', engine: 'omnivoice', voice: 'omni-female', modelId: 'k2-fsa/OmniVoice', lang: 'multi', gender: 'Voice Design', label: '🌍 OmniVoice (Multilingual & Voice Design)', pip: ['omnivoice', 'soundfile', 'numpy', 'torch', 'huggingface_hub'], hfRepo: 'k2-fsa/OmniVoice', note: 'Custom multilingual female voice design & cloning', size: '~1.5 GB' },
    { id: 'voxcpm2', engine: 'voxcpm2', voice: 'vox-female', modelId: 'openbmb/VoxCPM2', lang: 'multi', gender: 'Voice Design', label: '🎙️ VoxCPM2 (Advanced Voice Design)', pip: ['voxcpm', 'soundfile', 'numpy', 'torch', 'huggingface_hub'], hfRepo: 'openbmb/VoxCPM2', note: 'OpenBMB expressive 48kHz voice design & cloning (Apache 2.0)', size: '~2 GB' }
  ];

  // Unified AI Ecosystem Hub (ALL models from user's specs + remove/favorite support!)
  const FULL_AI_CATALOG = [
    // Female TTS & Voice
    { id: 'YeeNyunn/nara-mini-v1', name: 'Nara Mini v1', cat: 'tts', size: '181 MB / voice', license: 'Apache 2.0', desc: 'Myanmar Female Voices (Htet Myat, Shoon, Thazin) — Direct Studio MP3 + Reader ONNX', url: 'https://huggingface.co/YeeNyunn/nara-mini-v1', pip: ['huggingface_hub'], hfRepo: 'YeeNyunn/nara-mini-v1', hfAllowPatterns: ['frontend/**', 'config.json', 'inference_config.json', 'onnx/shoon/**', 'onnx/htet-myat/**', 'onnx/thazin/**'], dirName: 'nara-mini-v1', zone: 'tts', removeType: 'dir', removeId: 'tts/nara-mini-v1' },
    { id: 'freococo/MyanmarTTS', name: 'MyanmarTTS (31.6M)', cat: 'tts', size: '~125 MB', license: 'Open Source', desc: 'Lightweight 31.6M Burmese TTS model (44.1kHz)', url: 'https://huggingface.co/freococo/MyanmarTTS', pip: ['myanmartts', 'soundfile', 'numpy', 'torch', 'huggingface_hub'], hfRepo: 'freococo/MyanmarTTS', dirName: 'myanmar-tts', zone: 'tts', removeType: 'dir', removeId: 'tts/myanmar-tts' },
    { id: 'freococo/F5-Myanmar-TTS', name: 'F5 Myanmar TTS', cat: 'tts', size: '~1.2 GB', license: 'Open Source', desc: 'Burmese TTS & Female Voice Cloning', url: 'https://huggingface.co/freococo/F5-Myanmar-TTS', pip: ['f5-myanmar-tts', 'soundfile', 'numpy', 'torch', 'huggingface_hub'], hfRepo: 'freococo/F5-Myanmar-TTS', dirName: 'f5-myanmar-tts', zone: 'tts', removeType: 'dir', removeId: 'tts/f5-myanmar-tts' },
    { id: 'aungzaythant/Howard-0.6B', name: 'Howard 0.6B (MM+EN · Q8/Q4)', cat: 'tts', size: '920 MB – 1.28 GB', license: 'Apache 2.0', desc: 'Qwen3-TTS fine-tuned for Burmese + English words + Cloning (24kHz)', url: 'https://huggingface.co/aungzaythant/Howard-0.6B', pip: ['qwen-tts', 'soundfile', 'numpy', 'torch', 'huggingface_hub'], hfRepo: 'aungzaythant/Howard-0.6B', dirName: 'howard-0.6b', zone: 'tts', removeType: 'dir', removeId: 'tts/howard-0.6b' },
    { id: 'k2-fsa/OmniVoice', name: 'OmniVoice', cat: 'tts', size: '~1.5 GB', license: 'Apache 2.0', desc: 'Multilingual TTS & Female Voice Design (600+ Languages)', url: 'https://huggingface.co/k2-fsa/OmniVoice', pip: ['omnivoice', 'soundfile', 'numpy', 'torch', 'huggingface_hub'], hfRepo: 'k2-fsa/OmniVoice', dirName: 'omnivoice', zone: 'tts', removeType: 'dir', removeId: 'tts/omnivoice' },
    { id: 'openbmb/VoxCPM2', name: 'VoxCPM2', cat: 'tts', size: '~2.0 GB', license: 'Apache 2.0', desc: 'OpenBMB Advanced Expressive 48kHz Voice Design & Cloning', url: 'https://huggingface.co/openbmb/VoxCPM2', pip: ['voxcpm', 'soundfile', 'numpy', 'torch', 'huggingface_hub'], hfRepo: 'openbmb/VoxCPM2', dirName: 'voxcpm2', zone: 'tts', removeType: 'dir', removeId: 'tts/voxcpm2' },
    { id: 'onnx-community/Kokoro-82M-v1.0-ONNX', name: 'Kokoro 82M (8-bit ONNX)', cat: 'tts', size: '92.4 MB', license: 'Apache 2.0', desc: 'Multi-voice English TTS (af_bella, af_sarah, bf_emma)', url: 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX', pip: ['kokoro', 'soundfile', 'numpy', 'huggingface_hub'], hfRepo: 'onnx-community/Kokoro-82M-v1.0-ONNX', dirName: 'Kokoro-82M-v1.0-ONNX', zone: 'tts', removeType: 'dir', removeId: 'tts/Kokoro-82M-v1.0-ONNX' },
    { id: 'KittenML/kitten-tts-nano-0.8-int8', name: 'KittenTTS Nano / Micro / Mini', cat: 'tts', size: '25 / 41 / 80 MB', license: 'Apache 2.0', desc: 'CPU-only ultra-light Female Voices: Bella, Luna, Rosie, Kiki', url: 'https://huggingface.co/KittenML/kitten-tts-nano-0.8-int8', pip: ['kittentts', 'soundfile', 'huggingface_hub'], hfRepo: 'KittenML/kitten-tts-nano-0.8-int8', dirName: 'kitten-tts-nano-0.8-int8', zone: 'tts', removeType: 'dir', removeId: 'tts/kitten-tts-nano-0.8-int8' },
    { id: 'edge-tts', name: 'Edge Neural Voices (Nilar/Jenny/Sonia)', cat: 'tts', size: '~2 MB pkg', license: 'Free Cloud API', desc: 'Immediate crisp Burmese Female (my-MM-NilarNeural) & EN Female MP3', url: 'https://github.com/rany2/edge-tts', pip: ['edge-tts'], removeType: 'pip', removeId: 'edge-tts' },

    // ASR (Speech-to-Text)
    { id: 'aungzaythant/Raj-0.6B', name: 'Raj 0.6B (MM+EN ASR)', cat: 'asr', size: '~650 MB', license: 'Apache 2.0', desc: 'Burmese-English Code-Switching Speech Recognition (Apple Silicon MLX/GGUF)', url: 'https://huggingface.co/aungzaythant/Raj-0.6B', pip: ['huggingface_hub', 'mlx-whisper'], hfRepo: 'aungzaythant/Raj-0.6B', dirName: 'Raj-0.6B', zone: 'models', removeType: 'dir', removeId: 'models/Raj-0.6B' },

    // Burmese / SEA / Bilingual LLMs (Ollama)
    { id: 'hf.co/aisingapore/Nemotron-SEA-LION-v5-E4B-GGUF:Q4_K_M', name: 'Nemotron SEA-LION v5 E4B', cat: 'llm', size: '5.34 GB', license: 'Gemma/Apache', desc: 'AI Singapore 64K Burmese+English Research LLM', url: 'https://huggingface.co/aisingapore/Nemotron-SEA-LION-v5-E4B-GGUF', ollamaTag: 'hf.co/aisingapore/Nemotron-SEA-LION-v5-E4B-GGUF:Q4_K_M', removeType: 'ollama' },
    { id: 'hf.co/aisingapore/Gemma-SEA-LION-v5-E2B-GGUF:Q4_K_M', name: 'Gemma SEA-LION v5 E2B', cat: 'llm', size: '3.43 GB (128K)', license: 'Gemma', desc: 'Lightweight SEA bilingual model', url: 'https://huggingface.co/aisingapore/Gemma-SEA-LION-v5-E2B-GGUF', ollamaTag: 'hf.co/aisingapore/Gemma-SEA-LION-v5-E2B-GGUF:Q4_K_M', removeType: 'ollama' },
    { id: 'hf.co/aisingapore/Qwen-SEA-LION-v5-9B-GGUF:Q4_K_M', name: 'Qwen SEA-LION v5 9B', cat: 'llm', size: '5.78 GB', license: 'Apache 2.0', desc: 'High-accuracy Burmese & English essay model', url: 'https://huggingface.co/aisingapore/Qwen-SEA-LION-v5-9B-GGUF', ollamaTag: 'hf.co/aisingapore/Qwen-SEA-LION-v5-9B-GGUF:Q4_K_M', removeType: 'ollama' },
    { id: 'qwen3.5:0.8b', name: 'Qwen 3.5 0.8B', cat: 'llm', size: '1.2–1.3 GB (256K)', license: 'Apache 2.0', desc: 'Instant Categories, Tags & Quick Summaries', url: 'https://huggingface.co/Qwen/Qwen3.5-0.8B', ollamaTag: 'qwen3.5:0.8b', removeType: 'ollama' },
    { id: 'qwen3.5:2b', name: 'Qwen 3.5 2B', cat: 'llm', size: '2.7–3.1 GB (256K)', license: 'Apache 2.0', desc: 'Fast text & metadata checks', url: 'https://huggingface.co/Qwen/Qwen3.5-2B', ollamaTag: 'qwen3.5:2b', removeType: 'ollama' },
    { id: 'qwen3.5:4b', name: 'Qwen 3.5 4B', cat: 'llm', size: '3.3–4.0 GB (256K)', license: 'Apache 2.0', desc: 'Lightweight Editorial Assistant', url: 'https://huggingface.co/Qwen/Qwen3.5-4B', ollamaTag: 'qwen3.5:4b', removeType: 'ollama' },
    { id: 'qwen3.5:9b', name: 'Qwen 3.5 9B', cat: 'llm', size: '6.6–7.6 GB (256K)', license: 'Apache 2.0', desc: 'Deep Article & Research Review', url: 'https://huggingface.co/Qwen/Qwen3.5-9B', ollamaTag: 'qwen3.5:9b', removeType: 'ollama' },
    { id: 'gpt-oss:20b', name: 'OpenAI GPT-OSS 20B', cat: 'llm', size: '14 GB (128K)', license: 'Apache 2.0', desc: 'Reasoning, Structured JSON & Function Calling', url: 'https://openai.com/index/introducing-gpt-oss/', ollamaTag: 'gpt-oss:20b', removeType: 'ollama' },

    // Burmese Style Transfer & Classification (DatarrX)
    { id: 'DatarrX/myX-TransStyle-S2W', name: 'myX-TransStyle-S2W (Spoken → Formal)', cat: 'style', size: '2.8 GB', license: 'MIT / NLLB CC-BY-NC check', desc: 'Converts conversational Burmese into formal literary/academic style', url: 'https://huggingface.co/DatarrX/myX-TransStyle-S2W', pip: ['transformers', 'sentencepiece', 'torch'], hfRepo: 'DatarrX/myX-TransStyle-S2W', zone: 'models', removeType: 'dir', removeId: 'models/myX-TransStyle-S2W' },
    { id: 'DatarrX/myX-TransStyle-W2S', name: 'myX-TransStyle-W2S (Written → Spoken Podcast)', cat: 'style', size: '2.8 GB', license: 'MIT / NLLB CC-BY-NC check', desc: 'Converts formal essays into natural spoken script before Female Voice TTS', url: 'https://huggingface.co/DatarrX/myX-TransStyle-W2S', pip: ['transformers', 'sentencepiece', 'torch'], hfRepo: 'DatarrX/myX-TransStyle-W2S', zone: 'models', removeType: 'dir', removeId: 'models/myX-TransStyle-W2S' },
    { id: 'DatarrX/myX-StyleClassifier', name: 'myX-StyleClassifier', cat: 'style', size: '~450 MB', license: 'Open Source', desc: 'Detects Colloquial Spoken vs Literary Burmese prose', url: 'https://huggingface.co/DatarrX/myX-StyleClassifier', pip: ['transformers', 'torch'], hfRepo: 'DatarrX/myX-StyleClassifier', zone: 'models', removeType: 'dir', removeId: 'models/myX-StyleClassifier' },

    // Translation Models
    { id: 'tencent/HY-MT3-1.8B', name: 'Tencent Hy-MT3 1.8B (Q4_K_M)', cat: 'translation', size: '~1.13 GB', license: 'Apache 2.0', desc: 'Modern 102-language offline translation incl. Burmese + English', url: 'https://huggingface.co/tencent', pip: ['huggingface_hub'], removeType: 'dir', removeId: 'models/HY-MT3-1.8B' },
    { id: 'freococo/MyanmarTranslator-210M-Pro', name: 'MyanmarTranslator-210M-Pro', cat: 'translation', size: '420 MB (FP16)', license: 'Open Source', desc: 'Dedicated Burmese ↔ English lightweight translator', url: 'https://huggingface.co/freococo/MyanmarTranslator-210M-Pro', pip: ['transformers', 'sentencepiece', 'torch', 'huggingface_hub'], hfRepo: 'freococo/MyanmarTranslator-210M-Pro', zone: 'models', removeType: 'dir', removeId: 'models/MyanmarTranslator-210M-Pro' },
    { id: 'freococo/MyTranslation_300M_Base', name: 'MyTranslation 300M Base', cat: 'translation', size: '598 MB', license: 'Apache 2.0', desc: 'Formal & spoken English ↔ Burmese translator', url: 'https://huggingface.co/freococo/MyTranslation_300M_Base', pip: ['transformers', 'sentencepiece', 'torch', 'huggingface_hub'], hfRepo: 'freococo/MyTranslation_300M_Base', zone: 'models', removeType: 'dir', removeId: 'models/MyTranslation_300M_Base' },
    { id: 'mydubber-org/m2m100-418M-ct2-int8', name: 'M2M100 418M INT8 (CTranslate2 CPU)', cat: 'translation', size: '496 MB', license: 'MIT (Commercial OK)', desc: 'Fast CPU-only offline Burmese ↔ English translation (no GPU needed)', url: 'https://huggingface.co/mydubber-org/m2m100-418M-ct2-int8', pip: ['ctranslate2', 'transformers', 'huggingface_hub'], hfRepo: 'mydubber-org/m2m100-418M-ct2-int8', zone: 'models', removeType: 'dir', removeId: 'models/m2m100-418M-ct2-int8' },
    { id: 'JustFrederik/nllb-200-distilled-600M-ct2-int8', name: 'NLLB-200 600M INT8 (MM + EN + Shan)', cat: 'translation', size: '647 MB', license: 'CC BY-NC 4.0 (Non-commercial)', desc: 'Includes Burmese, English & Shan (shn_Mymr) — note NC license', url: 'https://huggingface.co/JustFrederik/nllb-200-distilled-600M-ct2-int8', pip: ['ctranslate2', 'transformers', 'huggingface_hub'], hfRepo: 'JustFrederik/nllb-200-distilled-600M-ct2-int8', zone: 'models', removeType: 'dir', removeId: 'models/nllb-200-distilled-600M-ct2-int8' },
    { id: 'Ko-Yin-Maung/mig-mt-2.5b-eng-mya', name: 'MIG-MT 2.5B (EN → MM)', cat: 'translation', size: '~5 GB', license: 'Open Weights', desc: 'Fine-tuned specifically for English -> Burmese translation', url: 'https://huggingface.co/Ko-Yin-Maung/mig-mt-2.5b-eng-mya', pip: ['huggingface_hub'], hfRepo: 'Ko-Yin-Maung/mig-mt-2.5b-eng-mya', zone: 'models', removeType: 'dir', removeId: 'models/mig-mt-2.5b-eng-mya' },

    // Burmese & Multilingual Semantic Embedding Models
    { id: 'DatarrX/myX-Semantic-Light', name: 'myX-Semantic-Light (Burmese 384d)', cat: 'embedding', size: '~120 MB (0.1B)', license: 'Apache 2.0', desc: '500K Burmese pairs · Semantic Search & Internal Link Suggestions (128 tokens chunked)', url: 'https://huggingface.co/DatarrX/myX-Semantic-Light', pip: ['sentence-transformers', 'huggingface_hub'], hfRepo: 'DatarrX/myX-Semantic-Light', zone: 'models', removeType: 'dir', removeId: 'models/myX-Semantic-Light' },
    { id: 'DatarrX/myX-Semantic', name: 'myX-Semantic (Burmese Similarity)', cat: 'embedding', size: '~450 MB (0.1B)', license: 'Apache 2.0', desc: 'High-precision Burmese sentence & article similarity', url: 'https://huggingface.co/DatarrX/myX-Semantic', pip: ['sentence-transformers', 'huggingface_hub'], hfRepo: 'DatarrX/myX-Semantic', zone: 'models', removeType: 'dir', removeId: 'models/myX-Semantic' },
    { id: 'minishlab/blink-multilingual-64M-int8', name: 'Blink Multilingual 64M INT8', cat: 'embedding', size: '64M (Ultra-light)', license: 'MIT', desc: 'Ultra-fast static multilingual embeddings', url: 'https://huggingface.co/minishlab/blink-multilingual-64M-int8', pip: ['huggingface_hub'], hfRepo: 'minishlab/blink-multilingual-64M-int8', zone: 'models', removeType: 'dir', removeId: 'models/blink-multilingual-64M-int8' },
    { id: 'sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2', name: 'Multilingual MiniLM-L12-v2', cat: 'embedding', size: '0.1B (~470 MB)', license: 'Apache 2.0', desc: 'Sentence similarity across 50+ languages', url: 'https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2', pip: ['sentence-transformers'], hfRepo: 'sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2', zone: 'models', removeType: 'dir', removeId: 'models/paraphrase-multilingual-MiniLM-L12-v2' },
    { id: 'intfloat/multilingual-e5-small', name: 'Multilingual E5 Small', cat: 'embedding', size: '0.1B (~470 MB)', license: 'MIT', desc: 'Compact multilingual semantic retrieval', url: 'https://huggingface.co/intfloat/multilingual-e5-small', pip: ['sentence-transformers'], hfRepo: 'intfloat/multilingual-e5-small', zone: 'models', removeType: 'dir', removeId: 'models/multilingual-e5-small' },
    { id: 'Alibaba-NLP/gte-multilingual-base', name: 'GTE Multilingual Base', cat: 'embedding', size: '0.3B (Long ctx)', license: 'Apache 2.0', desc: 'Long-article multilingual search', url: 'https://huggingface.co/Alibaba-NLP/gte-multilingual-base', pip: ['sentence-transformers'], hfRepo: 'Alibaba-NLP/gte-multilingual-base', zone: 'models', removeType: 'dir', removeId: 'models/gte-multilingual-base' },
    { id: 'sentence-transformers/LaBSE', name: 'LaBSE', cat: 'embedding', size: '0.5B', license: 'Apache 2.0', desc: 'Cross-language MM <-> EN sentence similarity', url: 'https://huggingface.co/sentence-transformers/LaBSE', pip: ['sentence-transformers'], hfRepo: 'sentence-transformers/LaBSE', zone: 'models', removeType: 'dir', removeId: 'models/LaBSE' },
    { id: 'microsoft/harrier-oss-v1-0.6b', name: 'Harrier OSS v1 0.6B', cat: 'embedding', size: '0.6B', license: 'MIT', desc: 'Microsoft multilingual retrieval embedding', url: 'https://huggingface.co/microsoft/harrier-oss-v1-0.6b', pip: ['huggingface_hub'], hfRepo: 'microsoft/harrier-oss-v1-0.6b', zone: 'models', removeType: 'dir', removeId: 'models/harrier-oss-v1-0.6b' },
    { id: 'jinaai/jina-embeddings-v3', name: 'Jina Embeddings v3', cat: 'embedding', size: '0.6B', license: 'CC BY-NC 4.0', desc: 'Advanced retrieval embeddings', url: 'https://huggingface.co/jinaai/jina-embeddings-v3', pip: ['huggingface_hub'], hfRepo: 'jinaai/jina-embeddings-v3', zone: 'models', removeType: 'dir', removeId: 'models/jina-embeddings-v3' },
    { id: 'bge-m3:567m', name: 'BGE-M3 567M (Ollama)', cat: 'embedding', size: '1.2 GB', license: 'MIT', desc: '100+ language hybrid semantic retrieval in Ollama', url: 'https://ollama.com/library/bge-m3', ollamaTag: 'bge-m3:567m', removeType: 'ollama' }
  ];

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function loadLocalPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      const p = raw ? JSON.parse(raw) : {};
      return {
        favorites: Array.isArray(p.favorites) ? p.favorites : ['macos-Samantha', 'kitten-luna', 'edge-nilar', 'hf.co/aisingapore/Nemotron-SEA-LION-v5-E4B-GGUF:Q4_K_M', 'aungzaythant/Howard-0.6B'],
        liked: Array.isArray(p.liked) ? p.liked : [],
        hidden: Array.isArray(p.hidden) ? p.hidden : [],
        removedCustom: Array.isArray(p.removedCustom) ? p.removedCustom : [],
        notes: p.notes && typeof p.notes === 'object' ? p.notes : {},
        defaultVoice: p.defaultVoice || 'macos-Samantha',
        defaultSpeed: Number(p.defaultSpeed || 1.0)
      };
    } catch {
      return { favorites: [], liked: [], hidden: [], removedCustom: [], notes: {}, defaultVoice: 'macos-Samantha', defaultSpeed: 1.0 };
    }
  }

  function loadCustomModels() {
    try {
      const raw = localStorage.getItem(HIDDEN_CUSTOM_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  function buildVoiceAndHubController(bridge) {
    const $ = (s) => document.querySelector(s);
    let prefs = loadLocalPrefs();
    let customModels = loadCustomModels();
    let activeFilter = 'all';
    let lastGeneratedAudio = null; // { filename, mime, base64, durationSec, size, voiceLabel, lang }
    let lastBridgeStatus = null;
    let mediaRecorder = null;
    let recordedChunks = [];
    let selectedRefAudio = null; // { base64, ext, name }

    const getBridgeUrl = () => String($('#local-bridge-url-input')?.value || 'http://127.0.0.1:4891').replace(/\/+$/, '');

    async function runNdjsonStream(url, opts = {}, meta = {}) {
      if (typeof global.HtetStudioProgress?.consumeNdjsonStream === 'function') {
        return global.HtetStudioProgress.consumeNdjsonStream(url, opts, meta);
      }
      const inlineEl = meta.inlineEl || null;
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), opts.timeoutMs || 600000);
      const task = global.HtetStudioProgress?.startTask?.({ title: meta.title || 'Working...', icon: meta.icon || '✨', detail: 'Connecting...', pct: 2, onCancel: () => ctrl.abort() });
      const drawInline = (pct, phase, detail = '', done = false, err = false) => {
        if (!inlineEl) return;
        inlineEl.classList.remove('hidden');
        const p = Math.max(0, Math.min(100, Number(pct) || 0));
        inlineEl.innerHTML = `<div class="space-y-1.5"><div class="flex items-center justify-between gap-2 text-xs"><span class="font-semibold text-charcoal truncate">${escapeHtml(phase || 'Processing...')}</span><span class="font-mono font-bold ${err ? 'text-rose-600' : done ? 'text-emerald-600' : 'text-vermilion'}">${p.toFixed(1)}%</span></div><div class="h-2 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden"><div class="h-full rounded-full ${err ? 'bg-rose-500' : done ? 'bg-emerald-500' : 'bg-vermilion'}" style="width:${p.toFixed(1)}%"></div></div>${detail ? `<div class="text-[11px] font-mono text-muted truncate">${escapeHtml(detail)}</div>` : ''}</div>`;
      };
      drawInline(2, 'Connecting to Mac Bridge...');
      try {
        const res = await fetch(url, { ...opts, signal: ctrl.signal, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'HtetStudio', ...(opts.headers || {}) } });
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('ndjson')) {
          const json = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
          task?.complete?.(json.message || 'Completed ✓', json.size || 0);
          drawInline(100, json.message || 'Completed ✓', '', true, false);
          return json;
        }
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = '';
        let finalDone = null;
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split('\n');
          buf = lines.pop() || '';
          for (const line of lines) {
            if (!line.trim()) continue;
            let ev = null;
            try { ev = JSON.parse(line); } catch {}
            if (!ev) continue;
            if (ev.type === 'error' || ev.error) throw new Error(ev.error || ev.message || 'Operation failed');
            if (ev.type === 'done') finalDone = ev;
            else {
              task?.update?.({ pct: ev.pct, loadedBytes: ev.loadedBytes, totalBytes: ev.totalBytes, phase: ev.phase || ev.status, detail: ev.detail, indeterminate: false });
              drawInline(ev.pct ?? 50, ev.phase || ev.status || 'Working...', ev.detail || '');
            }
          }
        }
        if (buf.trim()) {
          try {
            const ev = JSON.parse(buf.trim());
            if (ev.type === 'error' || ev.error) throw new Error(ev.error || ev.message);
            if (ev.type === 'done') finalDone = ev;
          } catch (err) { if (err && !/JSON/i.test(err.message)) throw err; }
        }
        const msg = finalDone?.message || 'Completed ✓';
        task?.complete?.(msg, finalDone?.size || 0);
        drawInline(100, msg, '', true, false);
        return finalDone || { ok: true };
      } catch (err) {
        task?.fail?.(err.message);
        drawInline(0, `⚠️ ${err.message}`, '', false, true);
        throw err;
      } finally { clearTimeout(t); }
    }

    async function bridgeReq(path, opts = {}) {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), opts.timeoutMs || 120000);
      try {
        const res = await fetch(`${getBridgeUrl()}${path}`, {
          ...opts,
          signal: ctrl.signal,
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'HtetStudio', ...(opts.headers || {}) }
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        return data;
      } finally {
        clearTimeout(t);
      }
    }

    async function persistPreferences() {
      try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch {}
      renderPreferencesMemorySummary();
      try {
        await bridgeReq('/api/local/preferences', {
          method: 'POST',
          timeoutMs: 3000,
          body: JSON.stringify({ preferences: prefs })
        });
      } catch {}
    }

    async function syncPreferencesFromMac() {
      try {
        const res = await bridgeReq('/api/local/status', { timeoutMs: 2500 });
        lastBridgeStatus = res;
        if (res.preferences && Array.isArray(res.preferences.favorites)) {
          const macHidden = Array.isArray(res.preferences.hidden) ? res.preferences.hidden : null;
          const macRemovedCustom = Array.isArray(res.preferences.removedCustom) ? res.preferences.removedCustom : null;
          prefs = {
            ...prefs,
            ...res.preferences,
            favorites: Array.from(new Set([...(res.preferences.favorites || []), ...prefs.favorites])),
            liked: Array.from(new Set([...(res.preferences.liked || []), ...prefs.liked])),
            hidden: macHidden !== null ? macHidden : prefs.hidden,
            removedCustom: macRemovedCustom !== null ? macRemovedCustom : (prefs.removedCustom || [])
          };
          localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
        }
      } catch {}
      renderVoiceSelector();
      renderHubGrid();
      renderPreferencesMemorySummary();
    }

    function isFavorite(id) { return prefs.favorites.includes(id); }
    function isHidden(id) { return prefs.hidden.includes(id); }

    function getRemovedItemsList() {
      const removedCustom = Array.isArray(prefs.removedCustom) ? prefs.removedCustom : [];
      const hiddenBuiltIn = FULL_AI_CATALOG.filter(m => isHidden(m.id));
      const hiddenPresets = FEMALE_VOICE_PRESETS
        .filter(v => isHidden(v.id))
        .map(v => ({
          id: v.id,
          name: `${v.voice} (Female Voice Preset)`,
          cat: 'tts',
          size: v.size || 'Voice',
          license: v.engine,
          desc: v.note || v.label,
          hfRepo: v.hfRepo,
          pip: v.pip,
          isVoicePreset: true
        }));
      const byId = new Map();
      [...hiddenBuiltIn, ...removedCustom, ...hiddenPresets].forEach(item => {
        if (item?.id && !byId.has(item.id)) byId.set(item.id, item);
      });
      return Array.from(byId.values());
    }

    function updateRemovedCounterBadge() {
      const count = getRemovedItemsList().length;
      const span = $('#hub-removed-count');
      if (span) span.textContent = String(count);
    }

    function renderPreferencesMemorySummary() {
      updateRemovedCounterBadge();
      const box = $('#voice-prefs-summary');
      if (!box) return;
      const favLabels = prefs.favorites.map(id => {
        const v = FEMALE_VOICE_PRESETS.find(x => x.id === id);
        if (v) return v.voice;
        const m = [...FULL_AI_CATALOG, ...customModels].find(x => x.id === id);
        return m ? m.name : id;
      });
      const defV = FEMALE_VOICE_PRESETS.find(x => x.id === prefs.defaultVoice);
      const removedCount = getRemovedItemsList().length;
      box.innerHTML = `
        <div class="flex flex-wrap items-center gap-2 text-[11px]">
          <span class="px-2.5 py-1 rounded-full bg-cream border border-hairline"><strong>🎙️ Preferred Female Voice:</strong> ${escapeHtml(defV?.label || prefs.defaultVoice)} (${prefs.defaultSpeed}x)</span>
          <span class="px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200"><strong>⭐ Saved Favorites (${prefs.favorites.length}):</strong> ${escapeHtml(favLabels.slice(0, 6).join(' · ') || 'None yet')}</span>
          ${removedCount ? `
            <button type="button" id="btn-open-removed-tab" class="px-2.5 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[10px] font-bold cursor-pointer hover:bg-rose-500/20">🗑 View ${removedCount} Removed</button>
            <button type="button" id="btn-restore-hidden-models" class="px-2.5 py-0.5 rounded-full bg-card border border-hairline text-[10px] font-semibold cursor-pointer hover:border-vermilion">↩ Restore All (${removedCount})</button>
          ` : ''}
        </div>`;
    }

    function renderVoiceSelector() {
      const sel = $('#tts-female-voice-select');
      if (!sel) return;
      // Sort favorites to the top so preferred voices are always first!
      const sorted = [...FEMALE_VOICE_PRESETS]
        .filter(v => !isHidden(v.id) && !(v.modelId && isHidden(v.modelId)))
        .sort((a, b) => (isFavorite(b.id) ? 1 : 0) - (isFavorite(a.id) ? 1 : 0));

      sel.innerHTML = sorted.map(v => {
        const star = isFavorite(v.id) ? '★ ' : '';
        return `<option value="${escapeHtml(v.id)}">${escapeHtml(`${star}${v.label}`)}</option>`;
      }).join('');
      if (sorted.some(v => v.id === prefs.defaultVoice)) sel.value = prefs.defaultVoice;
      const spd = $('#tts-speed-select');
      if (spd) {
        const targetRate = Number(prefs.defaultSpeed || 1.0);
        const matchOpt = Array.from(spd.options).find(o => Math.abs(Number(o.value) - targetRate) < 0.02);
        spd.value = matchOpt ? matchOpt.value : '1.0';
      }
    }

    function normalizeOllamaTag(id) {
      const s = String(id || '').trim().toLowerCase();
      return s && !s.includes(':') ? `${s}:latest` : s;
    }

    function getModelInstallMeta(item) {
      if (!lastBridgeStatus) return { installed: false, detail: 'Mac Bridge Offline' };
      if (item.ollamaTag) {
        const normTarget = normalizeOllamaTag(item.ollamaTag);
        const list = lastBridgeStatus.runtimes?.ollama?.models || [];
        const match = list.find(m => normalizeOllamaTag(m?.name) === normTarget && (m.sizeGb === null || m.sizeGb === undefined || Number(m.sizeGb) > 0));
        return match
          ? { installed: true, detail: match.sizeGb ? `${match.sizeGb} GB` : 'Ollama' }
          : { installed: false, detail: 'Not Downloaded' };
      }
      const ttsInfo = lastBridgeStatus.ttsInfo || {};
      const installedDirs = Array.isArray(ttsInfo.installedDirs) ? ttsInfo.installedDirs : [];
      const hfCached = Array.isArray(ttsInfo.hfCachedRepos) ? ttsInfo.hfCachedRepos : [];
      const details = ttsInfo.installedDetails || {};

      // Models that carry weights on disk must prove actual weight files exist (never pip wrapper alone!)
      if (item.hfRepo || (item.removeType === 'dir' && item.removeId)) {
        const dirHit = item.removeId && installedDirs.includes(item.removeId);
        const hfHit = item.hfRepo && hfCached.includes(item.hfRepo);
        if (dirHit || hfHit) {
          const meta = (item.removeId && details[item.removeId]) || (item.hfRepo && details[`hf:${item.hfRepo}`]);
          return { installed: true, detail: meta?.sizeMb ? `${meta.sizeMb} MB` : 'On Mac' };
        }
        return { installed: false, detail: 'Not Downloaded' };
      }
      if (item.removeType === 'pip' && item.removeId) {
        const key = item.removeId.replace(/-/g, '_');
        const hasPkg = Boolean(ttsInfo.pythonPackages?.[key]);
        return { installed: hasPkg, detail: hasPkg ? 'Runtime Pkg ✓' : 'Not Installed' };
      }
      return { installed: false, detail: 'Not Downloaded' };
    }

    function getModelInstallState(item) {
      return getModelInstallMeta(item).installed;
    }

    function renderHubGrid() {
      updateRemovedCounterBadge();
      const box = $('#ai-hub-models-grid');
      if (!box) return;
      const q = ($('#ai-hub-search-input')?.value || '').trim().toLowerCase();

      if (activeFilter === 'removed') {
        const removedAll = getRemovedItemsList().filter(m => !q || `${m.name} ${m.desc} ${m.id} ${m.cat}`.toLowerCase().includes(q));
        if (!removedAll.length) {
          box.innerHTML = `<div class="col-span-full text-center py-8 space-y-2">
            <p class="text-xs text-muted">${q ? 'Search filter ထဲတွင် ဖြုတ်ထားသော Model မတွေ့ရှိပါ' : 'ဖြုတ်ထားသော Model မရှိသေးပါ (Trash ဗလာဖြစ်နေပါသည် ✨)'}</p>
          </div>`;
          return;
        }
        const headerBanner = `
          <div class="col-span-full flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs">
            <span class="font-semibold text-charcoal">🗑 ဖြုတ်ထားသော Models &amp; Voices (${removedAll.length}) — ကြိုက်နှစ်သက်ရာကို Hub ထဲသို့ ပြန်ထည့်နိုင်ပါသည်</span>
            <button type="button" id="btn-restore-hidden-models" class="px-3 py-1 rounded-xl bg-vermilion text-white text-[11px] font-bold cursor-pointer hover:opacity-95">↩ Restore All (${removedAll.length})</button>
          </div>`;
        box.innerHTML = headerBanner + removedAll.map(m => {
          const meta = getModelInstallMeta(m);
          const isCustomRemoved = (prefs.removedCustom || []).some(c => c.id === m.id);
          return `
            <div class="p-3.5 rounded-2xl bg-cream/70 border border-rose-500/25 flex flex-col justify-between gap-2.5 text-xs">
              <div class="space-y-1.5">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <div class="font-bold text-charcoal flex items-center gap-1.5 flex-wrap">
                      <span>${escapeHtml(m.name)}</span>
                      <span class="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[10px] font-semibold">Removed</span>
                      ${meta.installed ? `<span class="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono">On Mac (${escapeHtml(meta.detail)})</span>` : ''}
                    </div>
                    <div class="text-[10px] text-muted mt-0.5">${escapeHtml(m.cat || 'model')} · ${escapeHtml(m.size || '')} · ${escapeHtml(m.license || '')}</div>
                  </div>
                </div>
                <p class="text-[11px] text-muted leading-snug">${escapeHtml(m.desc || m.id)}</p>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-hairline/70">
                <div class="flex items-center gap-1">
                  ${isCustomRemoved ? `<button type="button" data-hub-purge-custom="${escapeHtml(m.id)}" title="Delete permanently from list" class="px-2 py-1 rounded-lg bg-card border border-hairline text-[10px] text-muted hover:text-rose-600 cursor-pointer">✕ Forget</button>` : ''}
                </div>
                <div class="flex items-center gap-1">
                  <button type="button" data-hub-restore="${escapeHtml(m.id)}" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold cursor-pointer hover:opacity-95">↩ Restore</button>
                  ${!meta.installed && (m.ollamaTag || m.pip || m.hfRepo) ? `<button type="button" data-hub-restore-install="${escapeHtml(m.id)}" class="px-2.5 py-1 rounded-lg bg-charcoal text-ivory text-[10px] font-bold cursor-pointer hover:opacity-95">↩ + ⬇ Install</button>` : ''}
                </div>
              </div>
            </div>`;
        }).join('');
        return;
      }

      const all = [...FULL_AI_CATALOG, ...customModels].filter(m => !isHidden(m.id));
      const filtered = all.filter(m => {
        if (activeFilter === 'favorites' && !isFavorite(m.id)) return false;
        if (activeFilter === 'installed' && !getModelInstallState(m)) return false;
        if (!['all', 'favorites', 'installed'].includes(activeFilter) && m.cat !== activeFilter) return false;
        if (q && !(`${m.name} ${m.desc} ${m.id} ${m.cat}`.toLowerCase().includes(q))) return false;
        return true;
      }).sort((a, b) => (isFavorite(b.id) ? 1 : 0) - (isFavorite(a.id) ? 1 : 0));

      if (!filtered.length) {
        box.innerHTML = `<p class="text-xs text-muted col-span-full text-center py-6">${activeFilter === 'installed' && !lastBridgeStatus ? 'Mac Local Bridge ချိတ်ဆက်မှုမရှိသေး၍ Downloaded Models စာရင်း မစစ်ဆေးနိုင်သေးပါ' : 'ရွေးချယ်ထားသော Filter ထဲတွင် Model မတွေ့ရှိပါ'}</p>`;
        return;
      }

      box.innerHTML = filtered.map(m => {
        const fav = isFavorite(m.id);
        const liked = prefs.liked.includes(m.id);
        const installMeta = getModelInstallMeta(m);
        const installed = installMeta.installed;
        const note = prefs.notes[m.id] || '';
        const catBadge = {
          tts: '🎙️ TTS Voice',
          asr: '🎤 ASR Speech',
          llm: '🧠 LLM',
          style: '📝 Burmese Style',
          translation: '🌐 Translate',
          embedding: '🔗 Semantic'
        }[m.cat] || m.cat;

        const statusBadgeHtml = installed
          ? `<span class="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono">✓ Installed${installMeta.detail ? ` · ${escapeHtml(installMeta.detail)}` : ''}</span>`
          : `<span class="px-1.5 py-0.5 rounded bg-card border border-hairline text-muted text-[10px] font-medium">${lastBridgeStatus ? 'Not Downloaded' : 'Bridge Offline'}</span>`;

        return `
          <div class="p-3.5 rounded-2xl bg-cream border ${fav ? 'border-amber-500/60 shadow-2xs' : 'border-hairline'} flex flex-col justify-between gap-2.5 text-xs">
            <div class="space-y-1.5">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="font-bold text-charcoal flex items-center gap-1.5 flex-wrap">
                    <span>${escapeHtml(m.name)}</span>
                    ${statusBadgeHtml}
                  </div>
                  <div class="text-[10px] text-muted mt-0.5">${escapeHtml(catBadge)} · ${escapeHtml(m.size || '')} · ${escapeHtml(m.license || '')}</div>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" data-hub-fav="${escapeHtml(m.id)}" title="Favorite (Remember Priority)" class="px-1.5 py-1 rounded-lg border text-xs cursor-pointer ${fav ? 'bg-amber-500/20 border-amber-500 text-amber-600' : 'bg-card border-hairline text-muted'}">${fav ? '★' : '☆'}</button>
                  <button type="button" data-hub-like="${escapeHtml(m.id)}" title="Like (Tested Good)" class="px-1.5 py-1 rounded-lg border text-[11px] cursor-pointer ${liked ? 'bg-emerald-500/20 border-emerald-500 text-emerald-700' : 'bg-card border-hairline text-muted'}">👍</button>
                </div>
              </div>
              <p class="text-[11px] text-muted leading-snug">${escapeHtml(m.desc)}</p>
              ${note ? `<div class="text-[10px] italic text-vermilion">📝 ${escapeHtml(note)}</div>` : ''}
            </div>

            <div class="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-hairline/70">
              <div class="flex items-center gap-1">
                ${m.url ? `<a href="${escapeHtml(m.url)}" target="_blank" rel="noopener" class="px-2 py-1 rounded-lg bg-card border border-hairline text-[10px] font-semibold text-charcoal hover:border-vermilion">HF/Info ↗</a>` : ''}
                <button type="button" data-hub-note="${escapeHtml(m.id)}" class="px-2 py-1 rounded-lg bg-card border border-hairline text-[10px] font-semibold cursor-pointer">📝 Note</button>
              </div>
              <div class="flex items-center gap-1">
                <button type="button" data-hub-use="${escapeHtml(m.id)}" title="Open &amp; Use inside Studio" class="px-2.5 py-1 rounded-lg bg-sky-600 text-white text-[10px] font-bold cursor-pointer hover:opacity-95">▶ Use</button>
                ${m.ollamaTag ? `<button type="button" data-hub-install-ollama="${escapeHtml(m.ollamaTag)}" class="px-2.5 py-1 rounded-lg ${installed ? 'bg-emerald-600 text-white' : 'bg-charcoal text-ivory'} text-[10px] font-bold cursor-pointer">${installed ? '↻ Re-Pull' : '⬇ Pull'}</button>`
                  : (m.pip || m.hfRepo) ? `<button type="button" data-hub-install-pack="${escapeHtml(m.id)}" class="px-2.5 py-1 rounded-lg ${installed ? 'bg-emerald-600 text-white' : 'bg-charcoal text-ivory'} text-[10px] font-bold cursor-pointer">${installed ? '✓ Re-Verify' : '⬇ Install'}</button>`
                  : ''}
                <button type="button" data-hub-remove="${escapeHtml(m.id)}" title="Uninstall from MacBook &amp; Move to Removed" class="px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/25 text-[10px] font-bold cursor-pointer">🗑 Remove</button>
              </div>
            </div>
          </div>`;
      }).join('');
    }

    async function synthesizeFemaleVoiceAudio() {
      const voiceId = $('#tts-female-voice-select')?.value || 'macos-Samantha';
      const preset = FEMALE_VOICE_PRESETS.find(v => v.id === voiceId) || FEMALE_VOICE_PRESETS[0];
      const srcMode = $('#tts-source-select')?.value || 'auto';
      const rate = parseFloat($('#tts-speed-select')?.value || '1.0') || 1.0;
      const fmt = $('#tts-format-select')?.value || 'mp3';
      const statusEl = $('#tts-gen-status');

      prefs.defaultVoice = voiceId;
      prefs.defaultSpeed = rate;
      persistPreferences();

      let text = ($('#tts-custom-text')?.value || '').trim();
      if (!text) {
        if (srcMode === 'en') text = ($('#editor-en')?.innerText || '').trim();
        else if (srcMode === 'mm') text = ($('#editor-mm')?.innerText || '').trim();
        else if (srcMode === 'selection') text = (window.getSelection()?.toString() || '').trim();
        else text = preset.lang === 'en'
          ? (($('#editor-en')?.innerText || '').trim() || ($('#editor-mm')?.innerText || '').trim())
          : (($('#editor-mm')?.innerText || '').trim() || ($('#editor-en')?.innerText || '').trim());
      }

      if (!text) return bridge.toast?.('အသံထုတ်ရန် Editor ထဲတွင် စာသားထည့်သွင်းပါ (သို့ Custom Text တွင် ရိုက်ထည့်ပါ)', 'info');

      const payload = bridge.collectPayload?.() || {};
      const slug = payload.slug || payload.id || payload.title_en || 'htet-article';

      if (statusEl) {
        statusEl.classList.remove('hidden');
        statusEl.textContent = `🎙️ Generating ${preset.voice} Female Voice (${fmt.toUpperCase()})...`;
      }

      // Nara Mini v1: Prefer native MacBook Python ONNX MP3 synthesizer when Bridge is online, fallback to In-Browser ONNX!
      let bridgeAvailableForNara = false;
      if (preset.engine === 'nara-browser') {
        try {
          if (lastBridgeStatus) {
            bridgeAvailableForNara = true;
          } else {
            await bridgeReq('/api/local/status', { timeoutMs: 1200 });
            bridgeAvailableForNara = true;
          }
        } catch { bridgeAvailableForNara = false; }
      }

      if (preset.engine === 'nara-browser' && !bridgeAvailableForNara) {
        if (!global.NaraHybridTTS?.synthesizeTextToBlob) {
          if (statusEl) statusEl.textContent = '⚠️ Nara ONNX Engine script not loaded yet — reload page to try again.';
          return;
        }
        const genBtn = $('#btn-voice-generate');
        if (genBtn) genBtn.disabled = true;
        const naraTask = global.HtetStudioProgress?.startTask({
          title: `Nara Mini v1 · ${preset.voice}`,
          icon: '🎙️',
          detail: 'Checking Nara model cache...',
          pct: 1,
          indeterminate: false,
          onChange: (snap) => {
            if (statusEl && global.HtetStudioProgress?.renderInlineProgress) {
              global.HtetStudioProgress.renderInlineProgress(statusEl, snap);
            }
          }
        });
        try {
          const out = await global.NaraHybridTTS.synthesizeTextToBlob({
            voice: preset.voice,
            text,
            onProgress: (p) => {
              naraTask?.update({
                pct: p.pct,
                loadedBytes: p.loadedBytes,
                totalBytes: p.totalBytes,
                phase: p.phase,
                detail: p.detail || '',
                indeterminate: false
              });
            }
          });

          const wavBuf = await out.blob.arrayBuffer();
          let finalMime = 'audio/wav';
          let finalFilename = `${slug.replace(/[^a-zA-Z0-9\-_]+/g, '-').slice(0, 40) || 'article'}-${preset.voice}-${new Date().toISOString().slice(0, 10)}.wav`;
          let finalBase64 = (() => {
            const bytes = new Uint8Array(wavBuf);
            let bin = '';
            for (let i = 0; i < bytes.length; i += 0x8000) {
              bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
            }
            return btoa(bin);
          })();
          let finalSize = wavBuf.byteLength;
          let finalDuration = out.durationSec;

          // If user requested MP3 and Mac Bridge is running, convert WAV -> MP3 + apply playback rate cleanly
          if (fmt === 'mp3' || Math.abs(rate - 1.0) > 0.02) {
            try {
              naraTask?.update({ pct: 98, phase: `Converting WAV → ${fmt.toUpperCase()} via Mac Bridge (ffmpeg)...`, indeterminate: false });
              const conv = await bridgeReq('/api/local/audio/convert', {
                method: 'POST',
                timeoutMs: 120000,
                body: JSON.stringify({ base64: finalBase64, slug, voice: preset.voice, rate, format: fmt })
              });
              if (conv?.ok && conv.base64) {
                finalMime = conv.mime || 'audio/mpeg';
                finalFilename = conv.filename || finalFilename.replace(/\.wav$/i, `.${fmt}`);
                finalBase64 = conv.base64;
                finalSize = conv.size || finalSize;
                finalDuration = conv.durationSec || finalDuration;
              }
            } catch {}
          }

          lastGeneratedAudio = {
            ok: true,
            filename: finalFilename,
            mime: finalMime,
            base64: finalBase64,
            size: finalSize,
            durationSec: finalDuration,
            lang: preset.lang,
            voiceLabel: preset.voice
          };

          const player = $('#tts-preview-audio');
          const resultBox = $('#tts-result-box');
          if (player) player.src = `data:${finalMime};base64,${finalBase64}`;
          if (resultBox) resultBox.classList.remove('hidden');
          const doneMsg = `✓ Audio Ready: ${finalFilename} (${Math.round(finalSize / 1024)} KB · ${finalDuration || '?'}s)`;
          naraTask?.complete(doneMsg, finalSize);
          if (statusEl && global.HtetStudioProgress?.renderInlineProgress) {
            global.HtetStudioProgress.renderInlineProgress(statusEl, { pct: 100, phase: doneMsg, loadedBytes: finalSize, totalBytes: finalSize, status: 'done' });
          }
          bridge.toast?.(`🎙️ Nara Mini v1 "${finalFilename}" ထုတ်ပြီးပါပြီ ✓`, 'ok');
        } catch (err) {
          naraTask?.fail(err.message);
          if (statusEl) statusEl.innerHTML = `<div class="text-rose-600 font-semibold">⚠️ ${escapeHtml(err.message)}</div>`;
          bridge.toast?.(err.message, 'error');
        } finally {
          if (genBtn) genBtn.disabled = false;
        }
        return;
      }

      const genBtn = $('#btn-voice-generate');
      if (genBtn) genBtn.disabled = true;
      const targetEngine = preset.engine === 'nara-browser' ? 'nara-mini-v1' : preset.engine;
      try {
        const res = await runNdjsonStream(
          `${getBridgeUrl()}/api/local/tts/synthesize`,
          {
            method: 'POST',
            timeoutMs: 600000,
            body: JSON.stringify({
              text,
              slug,
              engine: targetEngine,
              voice: preset.voice,
              modelId: preset.modelId || '',
              rate,
              format: fmt,
              refAudioBase64: selectedRefAudio?.base64 || '',
              refAudioExt: selectedRefAudio?.ext || 'wav',
              refText: ($('#tts-ref-text')?.value || '').trim(),
              stylePrompt: ($('#tts-style-prompt')?.value || '').trim(),
              stream: true
            })
          },
          { title: `Voice: ${preset.voice}`, icon: '🎙️', inlineEl: statusEl }
        );

        lastGeneratedAudio = {
          ...res,
          lang: preset.lang,
          voiceLabel: preset.voice
        };

        const player = $('#tts-preview-audio');
        const resultBox = $('#tts-result-box');
        if (player && res.base64) {
          player.src = `data:${res.mime};base64,${res.base64}`;
        }
        if (resultBox) resultBox.classList.remove('hidden');
        bridge.toast?.(`🎙️ Female Voice File "${res.filename}" ထုတ်ပြီးပါပြီ ✓`, 'ok');
      } catch (err) {
        if (String(err.message || '').includes('NEEDS_NATIVE_ENGINE:') && statusEl) {
          statusEl.classList.remove('hidden');
          statusEl.innerHTML = `
            <div class="space-y-2">
              <div class="text-xs font-semibold text-amber-800 dark:text-amber-300">ℹ️ ${escapeHtml(err.message.replace(/^NEEDS_NATIVE_ENGINE:[^:]+:\s*/, ''))}</div>
              <div class="flex flex-wrap gap-2">
                <button type="button" data-quick-voice-switch="edge-nilar" class="px-3 py-1.5 rounded-xl bg-vermilion text-white text-[11px] font-bold cursor-pointer">▶ Auto-Generate with Edge Neural (Nilar)</button>
                <button type="button" data-quick-voice-switch="nara-shoon" class="px-3 py-1.5 rounded-xl bg-charcoal text-ivory text-[11px] font-bold cursor-pointer">▶ Auto-Generate with Nara Mini v1 (Shoon)</button>
              </div>
            </div>`;
        }
        bridge.toast?.(err.message, 'error');
      } finally {
        if (genBtn) genBtn.disabled = false;
      }
    }

    async function attachGeneratedAudioToArticle() {
      if (!lastGeneratedAudio?.base64) {
        return bridge.toast?.('အရင်ဆုံး "Generate Audio File" ဖြင့် အသံဖိုင်ထုတ်ပါ', 'info');
      }
      const btn = $('#btn-tts-attach-article');
      if (btn) btn.disabled = true;
      try {
        const binStr = atob(lastGeneratedAudio.base64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        const blob = new Blob([bytes], { type: lastGeneratedAudio.mime || 'audio/mpeg' });
        const file = new File([blob], lastGeneratedAudio.filename, { type: lastGeneratedAudio.mime || 'audio/mpeg' });

        const isPriv = !!$('#compose-media-private')?.checked;
        const upRes = await bridge.uploadFileToR2?.(file, 'audio', isPriv);
        const uploadedUrl = typeof upRes === 'string' ? upRes : (upRes?.url || '');
        if (!uploadedUrl) throw new Error('R2 audio upload failed');

        const isEnTrack = lastGeneratedAudio.lang === 'en';
        const targetInp = isEnTrack && $('#field-audio-url-en') ? $('#field-audio-url-en') : $('#field-audio-url');
        if (targetInp) targetInp.value = uploadedUrl;
        if ($('#field-audio-voice')) $('#field-audio-voice').value = lastGeneratedAudio.voiceLabel || '';
        if ($('#field-audio-duration') && lastGeneratedAudio.durationSec) $('#field-audio-duration').value = String(lastGeneratedAudio.durationSec);
        if ($('#compose-audio-preview')) {
          $('#compose-audio-preview').src = uploadedUrl;
          $('#compose-audio-preview-wrap')?.classList.remove('hidden');
        }

        if ($('#chk-tts-also-embed-inline')?.checked) {
          bridge.insertHtmlAtCursor?.(`<figure class="my-4 p-3 rounded-2xl border border-hairline bg-cream"><figcaption class="text-xs font-semibold mb-1.5">🎧 Audio Article (${escapeHtml(lastGeneratedAudio.voiceLabel)})</figcaption><audio controls src="${escapeHtml(uploadedUrl)}" class="w-full"></audio></figure><p><br></p>`);
        }

        bridge.scheduleDraftSave?.();
        bridge.toast?.('🎧 Audio uploaded to R2 & attached to active article ✓ (Save Draft / Publish နှိပ်၍ Live တင်နိုင်ပါပြီ)', 'ok');
      } catch (err) {
        bridge.toast?.(err.message, 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    function downloadGeneratedAudio() {
      if (!lastGeneratedAudio?.base64) return;
      const a = document.createElement('a');
      a.href = `data:${lastGeneratedAudio.mime};base64,${lastGeneratedAudio.base64}`;
      a.download = lastGeneratedAudio.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }

    function init() {
      renderVoiceSelector();
      renderHubGrid();
      renderPreferencesMemorySummary();

      $('#btn-voice-generate')?.addEventListener('click', synthesizeFemaleVoiceAudio);
      $('#btn-tts-download')?.addEventListener('click', downloadGeneratedAudio);
      $('#btn-tts-attach-article')?.addEventListener('click', attachGeneratedAudioToArticle);

      $('#tts-ref-audio-input')?.addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        try {
          const buf = await f.arrayBuffer();
          const bytes = new Uint8Array(buf);
          let bin = '';
          for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
          selectedRefAudio = {
            base64: btoa(bin),
            ext: (f.name.split('.').pop() || 'wav').toLowerCase(),
            name: f.name
          };
          if ($('#tts-ref-audio-status')) $('#tts-ref-audio-status').textContent = `✓ Reference loaded: ${f.name} (${Math.round(f.size / 1024)} KB)`;
          $('#btn-tts-ref-clear')?.classList.remove('hidden');
        } catch (err) {
          bridge.toast?.('Failed to read reference audio file', 'error');
        }
      });
      $('#btn-tts-ref-clear')?.addEventListener('click', () => {
        selectedRefAudio = null;
        if ($('#tts-ref-audio-input')) $('#tts-ref-audio-input').value = '';
        if ($('#tts-ref-audio-status')) $('#tts-ref-audio-status').textContent = 'Default Studio Female Sample auto-used if empty.';
        $('#btn-tts-ref-clear')?.classList.add('hidden');
      });
      $('#voice-asr-file-input')?.addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (f && global.HtetStudioLocalActions?.transcribeAudioFile) {
          await global.HtetStudioLocalActions.transcribeAudioFile(f);
        }
        e.target.value = '';
      });

      $('#btn-voice-fav-toggle')?.addEventListener('click', () => {
        const id = $('#tts-female-voice-select')?.value;
        if (!id) return;
        if (isFavorite(id)) prefs.favorites = prefs.favorites.filter(x => x !== id);
        else prefs.favorites = [id, ...prefs.favorites];
        prefs.defaultVoice = id;
        persistPreferences();
        renderVoiceSelector();
        renderHubGrid();
        bridge.toast?.(isFavorite(id) ? '★ Saved as Favorite Female Voice ✓' : 'Removed from Favorites', 'ok');
      });

      $('#btn-tts-install-engine')?.addEventListener('click', async () => {
        const id = $('#tts-female-voice-select')?.value;
        const preset = FEMALE_VOICE_PRESETS.find(v => v.id === id);
        const statusEl = $('#tts-gen-status');
        if (!preset) return;

        if (preset.engine === 'nara-browser') {
          let macBridgeUp = false;
          try {
            if (lastBridgeStatus) macBridgeUp = true;
            else { await bridgeReq('/api/local/status', { timeoutMs: 1200 }); macBridgeUp = true; }
          } catch {}
          if (macBridgeUp) {
            try {
              await runNdjsonStream(
                `${getBridgeUrl()}/api/local/ai/install-pack`,
                {
                  method: 'POST',
                  timeoutMs: 600000,
                  body: JSON.stringify({
                    pipPackages: ['huggingface_hub', 'onnxruntime', 'numpy'],
                    hfRepo: 'YeeNyunn/nara-mini-v1',
                    allowPatterns: ['frontend/**', 'config.json', 'inference_config.json', `onnx/${preset.voice}/**`],
                    zone: 'tts',
                    subDir: 'nara-mini-v1',
                    stream: true
                  })
                },
                { title: `Install Nara · ${preset.voice}`, icon: '🎙️', inlineEl: statusEl }
              );
              bridge.toast?.(`✓ Nara Mini v1 (${preset.voice}) installed cleanly on MacBook ✓`, 'ok');
              syncPreferencesFromMac();
            } catch (err) { bridge.toast?.(err.message, 'error'); }
            return;
          }
          if (!global.NaraHybridTTS?.downloadVoice) return bridge.toast?.('Nara engine unavailable', 'error');
          const dlTask = global.HtetStudioProgress?.startTask({
            title: `Downloading Nara · ${preset.voice}`,
            icon: '🎙️',
            detail: 'Starting download...',
            pct: 1,
            indeterminate: false,
            onChange: (snap) => {
              if (statusEl && global.HtetStudioProgress?.renderInlineProgress) {
                global.HtetStudioProgress.renderInlineProgress(statusEl, snap);
              }
            }
          });
          try {
            await global.NaraHybridTTS.downloadVoice(preset.voice, (p) => {
              dlTask?.update({
                pct: p.pct,
                loadedBytes: p.loadedBytes,
                totalBytes: p.totalBytes,
                phase: p.phase,
                indeterminate: false
              });
            });
            dlTask?.complete(`Nara (${preset.voice}) Ready ✓`);
            if (statusEl && global.HtetStudioProgress?.renderInlineProgress) {
              global.HtetStudioProgress.renderInlineProgress(statusEl, { pct: 100, phase: `Nara Mini v1 (${preset.voice}) Offline Cache Ready ✓`, status: 'done' });
            }
            bridge.toast?.(`✓ Nara (${preset.voice}) downloaded & ready ✓`, 'ok');
          } catch (err) {
            dlTask?.fail(err.message);
            bridge.toast?.(err.message, 'error');
          }
          return;
        }

        if (!preset.pip && !preset.hfRepo) {
          return bridge.toast?.('ဤ Voice သည် macOS Built-in (0 MB) ဖြစ်၍ ထပ်သွင်းစရာမလိုပါ — ချက်ချင်း Generate နှိပ်နိုင်သည် ✓', 'ok');
        }
        try {
          await runNdjsonStream(
            `${getBridgeUrl()}/api/local/ai/install-pack`,
            {
              method: 'POST',
              timeoutMs: 600000,
              body: JSON.stringify({ pipPackages: preset.pip || [], hfRepo: preset.hfRepo || '', zone: 'tts', subDir: preset.engine, stream: true })
            },
            { title: `Install ${preset.voice}`, icon: '📦', inlineEl: statusEl }
          );
          bridge.toast?.(`✓ ${preset.engine} installed cleanly in ~/HtetStudioLocal ✓`, 'ok');
          syncPreferencesFromMac();
        } catch (err) { bridge.toast?.(err.message, 'error'); }
      });

      $('#tts-gen-status')?.addEventListener('click', (e) => {
        const sw = e.target.closest('[data-quick-voice-switch]');
        if (sw) {
          const targetVoice = sw.getAttribute('data-quick-voice-switch');
          const sel = $('#tts-female-voice-select');
          if (sel) sel.value = targetVoice;
          synthesizeFemaleVoiceAudio();
        }
      });

      // Spoken W2S narration converter button inside Voice Studio (with live streaming progress!)
      $('#btn-tts-prep-podcast-script')?.addEventListener('click', async () => {
        const edTxt = ($('#editor-mm')?.innerText || '').trim().slice(0, 4000);
        if (!edTxt) return bridge.toast?.('Editor ထဲတွင် မြန်မာစာမူထည့်သွင်းပါ', 'info');
        const statusEl = $('#tts-gen-status');
        try {
          const r = await runNdjsonStream(
            `${getBridgeUrl()}/api/local/translate/run`,
            { method: 'POST', timeoutMs: 300000, body: JSON.stringify({ task: 'w2s', text: edTxt, stream: true }) },
            { title: 'Written → Spoken (myX-W2S)', icon: '🎭', inlineEl: statusEl }
          );
          if ($('#tts-custom-text') && r?.output) {
            $('#tts-custom-text').value = r.output;
            bridge.toast?.('✓ Spoken narration script ready in TTS box ✓', 'ok');
          }
        } catch (err) { bridge.toast?.(err.message, 'error'); }
      });

      // Voice Typing (Live Mic or Raj-0.6B Record & Transcribe into Editor)
      $('#btn-asr-record-toggle')?.addEventListener('click', async () => {
        const btn = $('#btn-asr-record-toggle');
        if (mediaRecorder && mediaRecorder.state === 'recording') {
          mediaRecorder.stop();
          if (btn) btn.textContent = '🎤 Record Voice → Raj-0.6B';
          return;
        }
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          recordedChunks = [];
          mediaRecorder = new MediaRecorder(stream);
          mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunks.push(e.data); };
          mediaRecorder.onstop = async () => {
            stream.getTracks().forEach(t => t.stop());
            const blob = new Blob(recordedChunks, { type: 'audio/webm' });
            const arrBuf = await blob.arrayBuffer();
            let bin = '';
            new Uint8Array(arrBuf).forEach(b => { bin += String.fromCharCode(b); });
            bridge.toast?.('🎤 Transcribing via Raj-0.6B on MacBook...', 'info');
            try {
              const r = await bridgeReq('/api/local/asr/transcribe', {
                method: 'POST',
                timeoutMs: 120000,
                body: JSON.stringify({ base64: btoa(bin), modelId: 'aungzaythant/Raj-0.6B' })
              });
              if (r.text) {
                bridge.switchStudioTab?.('compose');
                bridge.insertHtmlAtCursor?.(`<p>${escapeHtml(r.text)}</p>`);
                bridge.toast?.('✓ Transcribed & inserted into Editor ✓', 'ok');
              }
            } catch (err) { bridge.toast?.(err.message, 'error'); }
          };
          mediaRecorder.start();
          if (btn) btn.textContent = '⏹️ Stop & Transcribe (Raj-0.6B)';
        } catch (err) {
          bridge.toast?.('Microphone permission required for voice recording', 'error');
        }
      });

      async function triggerOllamaPull(tag) {
        const pullTask = global.HtetStudioProgress?.startTask({
          title: `Pulling ${tag.split('/').pop()}`,
          icon: '🧠',
          detail: 'Connecting to Ollama / Mac Bridge...',
          pct: 2,
          indeterminate: false
        });
        bridge.toast?.(`Pulling Ollama model ${tag}...`, 'info');
        try {
          const res = await fetch(`${getBridgeUrl()}/api/local/ai/pull`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'HtetStudio' },
            body: JSON.stringify({ model: tag })
          });
          if (!res.ok) throw new Error(`Ollama pull failed (HTTP ${res.status})`);
          if (res.body && typeof res.body.getReader === 'function') {
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buf = '';
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buf += decoder.decode(value, { stream: true });
              const lines = buf.split('\n');
              buf = lines.pop() || '';
              for (const line of lines) {
                if (!line.trim()) continue;
                let j = null;
                try { j = JSON.parse(line); } catch {}
                if (j?.error) throw new Error(j.error);
                if (j?.total && j.completed >= 0) {
                  const pct = (j.completed / j.total) * 100;
                  pullTask?.update({
                    loadedBytes: j.completed,
                    totalBytes: j.total,
                    pct,
                    indeterminate: false,
                    phase: `${j.status || 'Downloading weights'} (${pct.toFixed(1)}%)`
                  });
                } else if (j?.status) {
                  pullTask?.update({ phase: j.status });
                }
              }
            }
          }
          pullTask?.complete(`Pulled ${tag.split('/').pop()} ✓`);
          bridge.toast?.(`✓ Pulled ${tag} ✓`, 'ok');
          syncPreferencesFromMac();
        } catch (err) {
          pullTask?.fail(err.message);
          bridge.toast?.(err.message, 'error');
        }
      }

      async function triggerPackInstall(m) {
        if (!m) return;
        bridge.toast?.(`Installing ${m.name} into ~/HtetStudioLocal...`, 'info');
        try {
          await runNdjsonStream(
            `${getBridgeUrl()}/api/local/ai/install-pack`,
            {
              method: 'POST',
              timeoutMs: 600000,
              body: JSON.stringify({ pipPackages: m.pip || [], hfRepo: m.hfRepo || '', allowPatterns: m.hfAllowPatterns || undefined, zone: m.zone || (m.cat === 'tts' ? 'tts' : 'models'), subDir: m.dirName || m.id.split('/').pop(), stream: true })
            },
            { title: `Installing ${m.name}`, icon: '📦' }
          );
          bridge.toast?.(`✓ Installed ${m.name} ✓`, 'ok');
          syncPreferencesFromMac();
        } catch (err) {
          bridge.toast?.(err.message, 'error');
        }
      }

      function restoreRemovedModel(id, alsoInstall = false) {
        prefs.hidden = prefs.hidden.filter(x => x !== id);
        const removedCustomIdx = (prefs.removedCustom || []).findIndex(c => c.id === id);
        if (removedCustomIdx !== -1) {
          const [restoredCustom] = prefs.removedCustom.splice(removedCustomIdx, 1);
          if (!customModels.some(x => x.id === id) && !FULL_AI_CATALOG.some(x => x.id === id)) {
            customModels.push(restoredCustom);
            try { localStorage.setItem(HIDDEN_CUSTOM_KEY, JSON.stringify(customModels)); } catch {}
          }
        }
        persistPreferences();
        renderVoiceSelector();
        renderHubGrid();
        const item = [...FULL_AI_CATALOG, ...customModels].find(x => x.id === id);
        bridge.toast?.(`↩ Restored "${item?.name || id}" back into AI Hub ✓`, 'ok');
        if (alsoInstall && item) {
          if (item.ollamaTag) triggerOllamaPull(item.ollamaTag);
          else if (item.pip || item.hfRepo) triggerPackInstall(item);
        }
      }

      function setActiveHubFilter(filterKey) {
        activeFilter = filterKey;
        document.querySelectorAll('[data-hub-filter]').forEach(b => {
          const on = b.getAttribute('data-hub-filter') === filterKey;
          const isRem = b.getAttribute('data-hub-filter') === 'removed';
          b.className = on
            ? 'px-3 py-1.5 rounded-xl text-xs font-bold bg-vermilion text-white cursor-pointer'
            : (isRem
              ? 'px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 cursor-pointer'
              : 'px-3 py-1.5 rounded-xl text-xs font-semibold bg-cream border border-hairline text-muted hover:text-charcoal cursor-pointer');
        });
        renderHubGrid();
      }

      // AI Hub Filter Tabs & Search
      document.querySelectorAll('[data-hub-filter]').forEach(btn => {
        btn.addEventListener('click', () => setActiveHubFilter(btn.getAttribute('data-hub-filter')));
      });
      $('#ai-hub-search-input')?.addEventListener('input', renderHubGrid);

      $('#ai-hub-models-grid')?.addEventListener('click', async (e) => {
        const favBtn = e.target.closest('[data-hub-fav]');
        if (favBtn) {
          const id = favBtn.getAttribute('data-hub-fav');
          prefs.favorites = isFavorite(id) ? prefs.favorites.filter(x => x !== id) : [id, ...prefs.favorites];
          persistPreferences();
          renderHubGrid();
          renderVoiceSelector();
          return;
        }
        const likeBtn = e.target.closest('[data-hub-like]');
        if (likeBtn) {
          const id = likeBtn.getAttribute('data-hub-like');
          prefs.liked = prefs.liked.includes(id) ? prefs.liked.filter(x => x !== id) : [...prefs.liked, id];
          persistPreferences();
          renderHubGrid();
          return;
        }
        const noteBtn = e.target.closest('[data-hub-note]');
        if (noteBtn) {
          const id = noteBtn.getAttribute('data-hub-note');
          const cur = prefs.notes[id] || '';
          const next = window.prompt('Personal preference note for this model (e.g., "Best female tone"):', cur);
          if (next !== null) {
            if (next.trim()) prefs.notes[id] = next.trim();
            else delete prefs.notes[id];
            persistPreferences();
            renderHubGrid();
          }
          return;
        }
        const olBtn = e.target.closest('[data-hub-install-ollama]');
        if (olBtn) {
          await triggerOllamaPull(olBtn.getAttribute('data-hub-install-ollama'));
          return;
        }
        const useBtn = e.target.closest('[data-hub-use]');
        if (useBtn) {
          const id = useBtn.getAttribute('data-hub-use');
          const m = [...FULL_AI_CATALOG, ...customModels].find(x => x.id === id);
          if (!m) return;
          if (m.cat === 'tts') {
            const preset = FEMALE_VOICE_PRESETS.find(v => v.modelId === id || v.id === id || (id.includes('nara') && v.engine === 'nara-browser') || (id.includes('Kokoro') && v.engine === 'kokoro') || (id.includes('Kitten') && v.engine === 'kitten-tts') || (id === 'edge-tts' && v.engine === 'edge-tts'));
            if (preset && $('#tts-female-voice-select')) {
              $('#tts-female-voice-select').value = preset.id;
              prefs.defaultVoice = preset.id;
              persistPreferences();
            }
            if (preset && ['howard-0.6b', 'f5-myanmar-tts', 'myanmar-tts', 'omnivoice', 'voxcpm2'].includes(preset.engine)) {
              const cd = $('#tts-clone-design-panel');
              if (cd) cd.open = true;
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
            bridge.toast?.(`🎙️ Selected "${m.name}" — ready to Generate Female Voice!`, 'ok');
          } else if (m.cat === 'asr') {
            $('#voice-asr-file-input')?.click();
          } else if (m.cat === 'translation' || m.cat === 'style') {
            const taskMap = {
              'freococo/MyTranslation_300M_Base': 'task:mytranslation',
              'freococo/MyanmarTranslator-210M-Pro': 'task:myanmartranslator',
              'Ko-Yin-Maung/mig-mt-2.5b-eng-mya': 'task:migmt',
              'mydubber-org/m2m100-418M-ct2-int8': 'task:m2m100',
              'JustFrederik/nllb-200-distilled-600M-ct2-int8': 'task:nllb200',
              'DatarrX/myX-TransStyle-S2W': 'task:s2w',
              'DatarrX/myX-TransStyle-W2S': 'task:w2s',
              'DatarrX/myX-StyleClassifier': 'task:style-classify'
            };
            global.HtetStudioLocalActions?.openTranslatorWithModel?.(taskMap[m.id] || `llm:${m.ollamaTag || m.id}`);
          } else if (m.cat === 'embedding') {
            global.HtetStudioLocalActions?.openSemanticWithModel?.(m.id.includes('bge-m3') ? 'bge-m3:567m' : m.id);
          } else if (m.cat === 'llm') {
            bridge.switchStudioTab?.('compose');
            const cp = $('#details-ai-copilot-panel');
            if (cp) { cp.open = true; cp.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
            if ($('#copilot-model-select') && (m.ollamaTag || m.id)) $('#copilot-model-select').value = m.ollamaTag || m.id;
            bridge.toast?.(`🧠 Using "${m.name}" in Compose Copilot ✓`, 'ok');
          }
          return;
        }
        const pkBtn = e.target.closest('[data-hub-install-pack]');
        if (pkBtn) {
          const id = pkBtn.getAttribute('data-hub-install-pack');
          const m = [...FULL_AI_CATALOG, ...customModels].find(x => x.id === id);
          await triggerPackInstall(m);
          return;
        }
        const restoreBtn = e.target.closest('[data-hub-restore]');
        if (restoreBtn) {
          restoreRemovedModel(restoreBtn.getAttribute('data-hub-restore'), false);
          return;
        }
        const restoreInstallBtn = e.target.closest('[data-hub-restore-install]');
        if (restoreInstallBtn) {
          restoreRemovedModel(restoreInstallBtn.getAttribute('data-hub-restore-install'), true);
          return;
        }
        const purgeBtn = e.target.closest('[data-hub-purge-custom]');
        if (purgeBtn) {
          const id = purgeBtn.getAttribute('data-hub-purge-custom');
          prefs.removedCustom = (prefs.removedCustom || []).filter(c => c.id !== id);
          prefs.hidden = prefs.hidden.filter(x => x !== id);
          persistPreferences();
          renderHubGrid();
          bridge.toast?.('✓ Custom entry removed from Trash permanently', 'ok');
          return;
        }
        const rmBtn = e.target.closest('[data-hub-remove]');
        if (rmBtn) {
          const id = rmBtn.getAttribute('data-hub-remove');
          const m = [...FULL_AI_CATALOG, ...customModels].find(x => x.id === id);
          if (!window.confirm(`"${m?.name || id}" ကို MacBook မှ Uninstall လုပ်ပြီး 🗑 Removed စာရင်းသို့ ရွှေ့ရန် သေချာပါသလား?\n\n(နောက်မှ 🗑 Removed Tab ထဲမှ အချိန်မရွေး ပြန်ထည့်နိုင်ပါသည်)`)) return;
          try {
            const hfParam = m?.hfRepo ? `&hfRepo=${encodeURIComponent(m.hfRepo)}` : '';
            if (m?.ollamaTag && getModelInstallState(m)) {
              await bridgeReq(`/api/local/ai/model?type=ollama&id=${encodeURIComponent(m.ollamaTag)}`, { method: 'DELETE' });
            } else if (m?.removeType && m?.removeId) {
              await bridgeReq(`/api/local/ai/model?type=${encodeURIComponent(m.removeType)}&id=${encodeURIComponent(m.removeId)}${hfParam}`, { method: 'DELETE' });
            }
          } catch {}
          if (customModels.some(x => x.id === id)) {
            const customEntry = customModels.find(x => x.id === id);
            customModels = customModels.filter(x => x.id !== id);
            try { localStorage.setItem(HIDDEN_CUSTOM_KEY, JSON.stringify(customModels)); } catch {}
            prefs.removedCustom = prefs.removedCustom || [];
            if (customEntry && !prefs.removedCustom.some(c => c.id === id)) {
              prefs.removedCustom.push(customEntry);
            }
          }
          if (!prefs.hidden.includes(id)) {
            prefs.hidden.push(id);
          }
          prefs.favorites = prefs.favorites.filter(x => x !== id);
          persistPreferences();
          syncPreferencesFromMac();
          bridge.toast?.(`🗑 Removed "${m?.name || id}" — 🗑 Removed Tab မှ ပြန်ထည့်နိုင်ပါသည်`, 'ok');
        }
      });

      document.addEventListener('click', (e) => {
        if (e.target.closest('#btn-open-removed-tab')) {
          setActiveHubFilter('removed');
          return;
        }
        if (e.target.closest('#btn-restore-hidden-models')) {
          const restoredCustomList = Array.isArray(prefs.removedCustom) ? prefs.removedCustom : [];
          restoredCustomList.forEach(entry => {
            if (entry?.id && !customModels.some(x => x.id === entry.id) && !FULL_AI_CATALOG.some(x => x.id === entry.id)) {
              customModels.push(entry);
            }
          });
          if (restoredCustomList.length) {
            try { localStorage.setItem(HIDDEN_CUSTOM_KEY, JSON.stringify(customModels)); } catch {}
          }
          prefs.hidden = [];
          prefs.removedCustom = [];
          persistPreferences();
          renderVoiceSelector();
          if (activeFilter === 'removed') setActiveHubFilter('all');
          else renderHubGrid();
          bridge.toast?.('↩ Restored all removed models & voices ✓', 'ok');
        }
      });

      // Add Custom HF / Ollama model form (also auto-restores if already removed!)
      $('#btn-add-custom-ai-model')?.addEventListener('click', () => {
        const id = ($('#custom-hub-model-id')?.value || '').trim();
        const cat = $('#custom-hub-model-cat')?.value || 'llm';
        if (!id) return bridge.toast?.('Model ID / HuggingFace Repo ထည့်ပါ', 'info');
        const wasHidden = isHidden(id) || (prefs.removedCustom || []).some(c => c.id === id);
        if (wasHidden || FULL_AI_CATALOG.some(x => x.id === id)) {
          restoreRemovedModel(id, false);
          if (!isFavorite(id)) prefs.favorites = [id, ...prefs.favorites];
          persistPreferences();
          if ($('#custom-hub-model-id')) $('#custom-hub-model-id').value = '';
          if (activeFilter === 'removed') setActiveHubFilter('all');
          else renderHubGrid();
          bridge.toast?.(`↩ Restored & ★ Favorited "${id.split('/').pop()}" ✓`, 'ok');
          return;
        }
        const entry = {
          id,
          name: id.split('/').pop(),
          cat,
          size: 'Custom',
          license: 'Custom',
          desc: `Added by author (${id})`,
          url: id.includes('/') && !id.includes(':') ? `https://huggingface.co/${id}` : '',
          ollamaTag: id.includes(':') ? id : undefined,
          hfRepo: id.includes('/') && !id.includes(':') ? id : undefined,
          pip: id.includes('/') && !id.includes(':') ? ['huggingface_hub'] : undefined,
          removeType: id.includes(':') ? 'ollama' : (id.includes('/') ? 'dir' : undefined),
          removeId: !id.includes(':') && id.includes('/') ? `${cat === 'tts' ? 'tts' : 'models'}/${id.split('/').pop()}` : undefined
        };
        customModels.push(entry);
        localStorage.setItem(HIDDEN_CUSTOM_KEY, JSON.stringify(customModels));
        prefs.favorites = [id, ...prefs.favorites];
        persistPreferences();
        if ($('#custom-hub-model-id')) $('#custom-hub-model-id').value = '';
        renderHubGrid();
        bridge.toast?.(`★ Added custom model "${entry.name}" ✓`, 'ok');
      });

      // Compose shortcut & Media panel shortcut
      $('#btn-compose-tts')?.addEventListener('click', () => bridge.switchStudioTab?.('voice'));
      $('#btn-open-voice-from-media')?.addEventListener('click', () => bridge.switchStudioTab?.('voice'));
      $('#btn-clear-article-audio')?.addEventListener('click', () => {
        if ($('#field-audio-url')) $('#field-audio-url').value = '';
        if ($('#field-audio-url-en')) $('#field-audio-url-en').value = '';
        if ($('#field-audio-voice')) $('#field-audio-voice').value = '';
        if ($('#field-audio-duration')) $('#field-audio-duration').value = '';
        $('#compose-audio-preview-wrap')?.classList.add('hidden');
        bridge.scheduleDraftSave?.();
        bridge.toast?.('Removed attached audio URL from article ✓', 'ok');
      });

      setTimeout(() => syncPreferencesFromMac(), 900);
    }

    init();
    return { syncPreferencesFromMac, renderHubGrid, synthesizeFemaleVoiceAudio };
  }

  global.HtetStudioVoice = { buildVoiceAndHubController, FEMALE_VOICE_PRESETS, FULL_AI_CATALOG };
})(window);

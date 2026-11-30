"""M0 spike: fetch metadata + audio for each Bilibili BV id, transcribe with local Whisper
(small model) using a glossary prompt, then delete the audio.

Usage: python3 -I scripts/spikes/m0_transcribe.py BV1xxxx BV1yyyy ...
Output: research/m0-transcripts/<bvid>/ (git-ignored): meta.json and audio.{json,srt,txt,tsv,vtt}
Needs: ffmpeg and openai-whisper on PATH. Uses an anonymous buvid3 cookie, not a login.
See docs/spikes/2026-11-30-bilibili-subtitles.md for findings and limits.
"""
import json, os, re, subprocess, sys, time, urllib.parse, urllib.request

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT_DIR = os.path.join(ROOT, "research", "m0-transcripts")

def anonymous_cookie():
    req = urllib.request.Request("https://api.bilibili.com/x/frontend/finger/spi", headers={"User-Agent": UA})
    return "buvid3=" + json.load(urllib.request.urlopen(req, timeout=15))["data"]["b_3"]

COOKIE = anonymous_cookie()
BASE_TERMS = ("Claude、Claude Code、Codex、GPT、ChatGPT、DeepSeek、通义千问、Qwen、Kimi、豆包、WorkBuddy、"
              "Cursor、Trae、MCP、Agent、Skill、Harness、API、prompt、token、PPT、Excel、HTML、Python、GitHub、VS Code")

def get(url, raw=False, extra=None):
    for i in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Referer": "https://www.bilibili.com/", "Cookie": COOKIE, **(extra or {})})
            with urllib.request.urlopen(req, timeout=30) as r:
                b = r.read()
                return b if raw else json.loads(b.decode())
        except Exception:
            if i == 2: raise
            time.sleep(3)

def glossary(meta):
    text = meta["title"] + " " + meta["desc"] + " " + " ".join(meta["tags"])
    latin = sorted(set(re.findall(r"[A-Za-z][A-Za-z0-9.+\-]{1,20}", text)), key=str.lower)
    extra = "、".join(latin[:25])
    return f"{meta['title']}。相关名词：{BASE_TERMS}" + (f"、{extra}" if extra else "") + "。"

def run(bvid):
    out = os.path.join(OUT_DIR, bvid); os.makedirs(out, exist_ok=True)
    if os.path.exists(os.path.join(out, "audio.txt")):
        print(bvid, "done already"); return
    v = get(f"https://api.bilibili.com/x/web-interface/view?bvid={bvid}")["data"]
    tags = [t["tag_name"] for t in get(f"https://api.bilibili.com/x/tag/archive/tags?bvid={bvid}").get("data") or []]
    meta = {"bvid": bvid, "url": f"https://www.bilibili.com/video/{bvid}", "title": v["title"], "desc": v["desc"],
            "owner": v["owner"]["name"], "duration_s": v["duration"], "pubdate": time.strftime("%Y-%m-%d", time.localtime(v["pubdate"])),
            "views": v["stat"]["view"], "tags": tags}
    meta["prompt"] = glossary(meta)
    json.dump(meta, open(os.path.join(out, "meta.json"), "w"), ensure_ascii=False, indent=1)
    play = get(f"https://api.bilibili.com/x/player/playurl?bvid={bvid}&cid={v['cid']}&fnval=16")["data"]
    audio = sorted(play["dash"]["audio"], key=lambda a: a["bandwidth"])[0]["baseUrl"]
    m4s, wav = os.path.join(out, "a.m4s"), os.path.join(out, "audio.wav")
    data = get(audio, raw=True, extra={"Range": "bytes=0-"})  # bilivideo.com CDN returns 567 without Range
    with open(m4s, "wb") as f:  # write only after a successful download
        f.write(data)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", m4s, "-ac", "1", "-ar", "16000", wav], check=True)
    os.remove(m4s)
    t0 = time.time()
    subprocess.run(["whisper", wav, "--model", "small", "--language", "zh", "--fp16", "False",
                    "--output_format", "all", "--output_dir", out, "--initial_prompt", meta["prompt"]],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    os.remove(wav)  # PRD: keep text only, delete audio
    print(f"{bvid} {v['duration']/60:.1f}min audio -> {(time.time()-t0)/60:.1f}min transcribe | {v['title'][:30]}", flush=True)

if __name__ == "__main__":
    for b in sys.argv[1:]:
        try:
            run(b)
        except Exception as e:
            print(b, "FAILED", e, flush=True)

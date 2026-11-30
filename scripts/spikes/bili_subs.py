"""Spike: can we read Bilibili subtitles without logging in?

For each BV id: view API -> cid + subtitle list; then player/wbi/v2 (WBI-signed)
-> subtitle list; if a subtitle_url exists, fetch it and count lines.
Run with and without an anonymous buvid3 cookie.
"""
import hashlib, json, sys, time, urllib.parse, urllib.request

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"
MIXIN = [46,47,18,2,53,8,23,32,15,50,10,31,58,3,45,35,27,43,5,49,33,9,42,19,29,28,14,39,12,38,41,13,37,48,7,16,24,55,40,61,26,17,0,1,60,51,30,4,22,25,54,21,56,59,6,63,57,62,11,36,20,34,44,52]

def get(url, cookie="", tries=3):
    for i in range(tries):
        try:
            return _get(url, cookie)
        except Exception:
            if i == tries - 1: raise
            time.sleep(2)

def _get(url, cookie=""):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Referer": "https://www.bilibili.com/", "Cookie": cookie})
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode())

def wbi_keys(cookie):
    d = get("https://api.bilibili.com/x/web-interface/nav", cookie)["data"]["wbi_img"]
    k = lambda u: u.rsplit("/", 1)[1].split(".")[0]
    raw = k(d["img_url"]) + k(d["sub_url"])
    return "".join(raw[i] for i in MIXIN)[:32]

def sign(params, mixin_key):
    params = dict(params, wts=int(time.time()))
    params = {k: "".join(c for c in str(v) if c not in "!'()*") for k, v in sorted(params.items())}
    q = urllib.parse.urlencode(params)
    return q + "&w_rid=" + hashlib.md5((q + mixin_key).encode()).hexdigest()

def check(bvid, cookie, mixin):
    v = get(f"https://api.bilibili.com/x/web-interface/view?bvid={bvid}", cookie)
    if v["code"] != 0:
        return {"bvid": bvid, "view": v["code"]}
    d = v["data"]
    cid = d["cid"]
    view_subs = len(d.get("subtitle", {}).get("list") or [])
    p = get("https://api.bilibili.com/x/player/wbi/v2?" + sign({"bvid": bvid, "cid": cid}, mixin), cookie)
    subs = ((p.get("data") or {}).get("subtitle") or {}).get("subtitles") or []
    out = {"bvid": bvid, "title": d["title"][:28], "dur_min": round(d["duration"] / 60),
           "view_subs": view_subs, "player_code": p["code"],
           "need_login_subtitle": (p.get("data") or {}).get("need_login_subtitle"),
           "subs": [(s.get("lan"), s.get("ai_type"), bool(s.get("subtitle_url"))) for s in subs]}
    for s in subs:
        if s.get("subtitle_url"):
            u = s["subtitle_url"]
            u = "https:" + u if u.startswith("//") else u
            body = get(u, cookie)["body"]
            out["lines"] = len(body)
            out["sample"] = [(round(b["from"]), b["content"]) for b in body[:3]]
            break
    return out

if __name__ == "__main__":
    cookie = sys.argv[1] if len(sys.argv) > 1 else ""
    mixin = wbi_keys(cookie)
    for bv in sys.argv[2:]:
        try:
            print(json.dumps(check(bv, cookie, mixin), ensure_ascii=False))
        except Exception as e:
            print(json.dumps({"bvid": bv, "error": str(e)[:120]}))
        time.sleep(1)

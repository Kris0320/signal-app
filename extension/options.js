const $ = id => document.getElementById(id);
chrome.storage.local.get(["key", "base", "watch"]).then(s => {
  $("key").value = s.key || "";
  $("base").value = s.base || "https://signal.wuqihang.com";
  $("watch").checked = s.watch !== false;
});
$("save").addEventListener("click", async () => {
  await chrome.storage.local.set({ key: $("key").value.trim(), base: $("base").value.trim() || "https://signal.wuqihang.com", watch: $("watch").checked });
  $("state").textContent = "正在检查…";
  const { status } = await chrome.runtime.sendMessage({ type: "test" });
  $("state").textContent = {
    200: "可以用了。以后添加到阅读清单的文章会自动存进 Signal 的「稍后读」。",
    403: "钥匙不对：只有负责人的阅读钥匙可以用（访客钥匙不行）。",
    503: "Signal 的服务器还没设置好存储（需要在 Vercel 添加 Upstash Redis）。",
    0: "连不上 Signal，检查一下网址和网络。",
  }[status] || `出错了（${status}）`;
  if (status === 200) chrome.runtime.sendMessage({ type: "run" });
});

// Upstash Redis over its REST interface (api/saved.js, api/videoguide.js).
// Upstash's REST interface: one command, or several in a pipeline.
// The names depend on the prefix chosen when connecting the database in Vercel (KV_, STORAGE_, UPSTASH_REDIS_, ...):
// the first ..._REST_API_URL / ..._REST_URL with its matching token is used.
export const envPair = () => {
  const env = process.env;
  for (const [u, t] of [["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"], ["KV_REST_API_URL", "KV_REST_API_TOKEN"]]) if (env[u] && env[t]) return [env[u], env[t]];
  for (const name of Object.keys(env)) {
    const m = name.match(/^(.*)_REST_(API_)?URL$/);
    const token = m && (env[`${m[1]}_REST_${m[2] || ""}TOKEN`]);
    if (m && token && /^https:\/\//.test(env[name])) return [env[name], token];
  }
  return [null, null];
};
export const [REDIS_URL, REDIS_TOKEN] = envPair();
export async function redis(...commands) {
  const pipe = commands.length > 1;
  const r = await fetch(pipe ? `${REDIS_URL}/pipeline` : REDIS_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(pipe ? commands : commands[0]),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`storage ${r.status}`);
  const j = await r.json();
  if (pipe) return j.map(x => { if (x.error) throw new Error(x.error); return x.result; });
  if (j.error) throw new Error(j.error);
  return j.result;
}


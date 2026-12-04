// Times Sprint: sends a push alert to every player whose best time on a board was just beaten.
// Called by the database for each new score with {"id": <score id>}; it re-reads the score itself, so the body can't fake one.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
webpush.setVapidDetails(
  "https://tron-dev88.github.io/times-sprint/",
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);

const TESTS: Record<string, string> = {
  "q-zero5": "Zeros to fives", "q-five": "Fives", "q-nine": "Nines",
  "q-memory": "Memory group", "q-64": "64 facts", "q-100": "100 facts final", all: "Sprint: all tables",
};
function label(key: string) {
  const [k, m] = key.split("|");
  const tag = m === "keys" ? " (keypad)" : m === "voice" ? " (voice)" : "";
  return (TESTS[k] ?? "Sprint: " + k.replace(/,/g, ", ") + "s") + tag;
}
const fmt = (s: number) => s < 60 ? s.toFixed(1) + "s" : Math.floor(s / 60) + ":" + (s % 60).toFixed(1).padStart(4, "0");
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const ok = (msg: string, status = 200) =>
  new Response(JSON.stringify({ msg }), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const body = await req.json().catch(() => ({}));

  // "Send me a test notification" button in the game: pushes one alert to the phone that asked.
  if (body?.test && typeof body.endpoint === "string") {
    const { data: s } = await sb.from("push_subs").select("endpoint,p256dh,auth").eq("endpoint", body.endpoint).maybeSingle();
    if (!s) return ok("not subscribed", 404);
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ title: "Times Sprint", body: "Test alert: notifications are working!", url: "./" }),
        { TTL: 600 },
      );
      return ok("sent");
    } catch (e) {
      const err = e as { statusCode?: number; body?: string; message?: string };
      return ok(`push service said ${err.statusCode ?? ""} ${err.body ?? err.message ?? ""}`.trim(), 502);
    }
  }

  const id = Number(body?.id ?? body?.record?.id);
  if (!Number.isFinite(id)) return ok("no id");

  const { data: row } = await sb.from("scores").select("id,quiz,name,time,notified").eq("id", id).maybeSingle();
  if (!row || row.notified) return ok("nothing to do");
  await sb.from("scores").update({ notified: true }).eq("id", id);

  const { data: others } = await sb.from("scores").select("name,time").eq("quiz", row.quiz).neq("id", id).limit(5000);
  const best = new Map<string, number>();
  for (const o of others ?? []) best.set(o.name, Math.min(best.get(o.name) ?? Infinity, o.time));

  const myOld = best.get(row.name) ?? Infinity;
  if (row.time >= myOld) return ok("not a new personal best");
  // players this score just passed: slower than the new time, but not already passed by this player's old best
  const passed = [...best].filter(([n, t]) => n !== row.name && t > row.time && t <= myOld);
  if (!passed.length) return ok("nobody passed");

  const { data: subs } = await sb.from("push_subs").select("endpoint,p256dh,auth,name").in("name", passed.map(([n]) => n));
  let sent = 0;
  for (const s of subs ?? []) {
    const theirs = best.get(s.name)!;
    const payload = JSON.stringify({
      title: `${row.name} beat your time!`,
      body: `${label(row.quiz)}: ${fmt(row.time)} vs your ${fmt(theirs)}. Tap to win it back.`,
      url: "./",
    });
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await sb.from("push_subs").delete().eq("endpoint", s.endpoint);
    }
  }
  return ok(`sent ${sent}`);
});

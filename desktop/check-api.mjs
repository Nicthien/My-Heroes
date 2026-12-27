// Shared by the checks that play through the real local servers without a browser.
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

export async function openCheckApi(stack) {
  const db = createClient(stack.supabaseUrl, stack.serviceRoleKey, { auth: { persistSession: false } });
  const rows = async (query) => {
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data;
  };
  // The start address signs the player in: keep its cookies like a browser would.
  const cookies = new Map();
  let next = stack.startUrl;
  for (let hop = 0; hop < 5 && next; hop += 1) {
    const response = await fetch(next, { redirect: "manual", headers: { cookie: [...cookies].map((pair) => pair.join("=")).join("; ") } });
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(";");
      cookies.set(pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1));
    }
    const location = response.headers.get("location");
    next = location ? new URL(location, next).href : null;
  }
  const api = async (path, body, method = "POST") => {
    const response = await fetch(`${stack.url}/api${path}`, {
      method,
      headers: { "content-type": "application/json", origin: stack.url, cookie: [...cookies].map((pair) => pair.join("=")).join("; ") },
      body: body && JSON.stringify(body),
    });
    const data = await response.json();
    return { ok: response.ok, status: response.status, data };
  };
  const must = async (...args) => {
    const result = await api(...args);
    assert.ok(result.ok, `${args[0]} ${JSON.stringify(args[1])}: ${result.status} ${JSON.stringify(result.data).slice(0, 300)}`);
    return result.data;
  };
  return { db, rows, api, must };
}

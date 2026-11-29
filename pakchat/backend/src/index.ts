export interface Env {
  DB: D1Database;
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

function id(prefix: string) {
  return prefix + "_" + crypto.randomUUID().replaceAll("-", "");
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (request.method === "GET" && path === "/api/health") {
        return json({ ok: true, service: "pakchat-api" });
      }

      if (request.method === "POST" && path === "/api/users") {
        const body = await request.json<{ name?: string; phone?: string }>();
        const name = body.name?.trim();
        const phone = body.phone?.trim();
        if (!name || !phone) return json({ error: "name and phone are required" }, 400);

        const existing = await env.DB.prepare("SELECT * FROM users WHERE phone = ?")
          .bind(phone).first();
        if (existing) return json(existing);

        const userId = id("usr");
        await env.DB.prepare(
          "INSERT INTO users(id,name,phone) VALUES(?,?,?)"
        ).bind(userId, name, phone).run();

        return json({ id: userId, name, phone }, 201);
      }

      if (request.method === "GET" && path === "/api/users/search") {
        const q = url.searchParams.get("q")?.trim() || "";
        const result = await env.DB.prepare(
          "SELECT id,name,phone FROM users WHERE name LIKE ? OR phone LIKE ? ORDER BY name LIMIT 20"
        ).bind("%" + q + "%", "%" + q + "%").all();
        return json(result.results);
      }

      if (request.method === "POST" && path === "/api/chats") {
        const body = await request.json<{ userA?: string; userB?: string }>();
        if (!body.userA || !body.userB || body.userA === body.userB) {
          return json({ error: "two different users are required" }, 400);
        }

        const existing = await env.DB.prepare(
          `SELECT c.id FROM chats c
           JOIN chat_members a ON a.chat_id=c.id AND a.user_id=?
           JOIN chat_members b ON b.chat_id=c.id AND b.user_id=?
           WHERE (SELECT COUNT(*) FROM chat_members x WHERE x.chat_id=c.id)=2
           LIMIT 1`
        ).bind(body.userA, body.userB).first();

        if (existing) return json(existing);

        const chatId = id("chat");
        await env.DB.batch([
          env.DB.prepare("INSERT INTO chats(id) VALUES(?)").bind(chatId),
          env.DB.prepare("INSERT INTO chat_members(chat_id,user_id) VALUES(?,?)").bind(chatId, body.userA),
          env.DB.prepare("INSERT INTO chat_members(chat_id,user_id) VALUES(?,?)").bind(chatId, body.userB),
        ]);
        return json({ id: chatId }, 201);
      }

      const messageMatch = path.match(/^\/api\/messages\/([^/]+)$/);
      if (request.method === "GET" && messageMatch) {
        const result = await env.DB.prepare(
          "SELECT id,chat_id,sender_id,body,created_at FROM messages WHERE chat_id=? ORDER BY created_at ASC LIMIT 200"
        ).bind(messageMatch[1]).all();
        return json(result.results);
      }

      if (request.method === "POST" && path === "/api/messages") {
        const body = await request.json<{ chatId?: string; senderId?: string; body?: string }>();
        const text = body.body?.trim();
        if (!body.chatId || !body.senderId || !text) return json({ error: "chatId, senderId and body are required" }, 400);

        const messageId = id("msg");
        await env.DB.prepare(
          "INSERT INTO messages(id,chat_id,sender_id,body) VALUES(?,?,?,?)"
        ).bind(messageId, body.chatId, body.senderId, text).run();

        return json({ id: messageId, chat_id: body.chatId, sender_id: body.senderId, body: text }, 201);
      }

      return json({ error: "Not found" }, 404);
    } catch (error) {
      return json({ error: String(error) }, 500);
    }
  },
};

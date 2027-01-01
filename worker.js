export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/video/status" && request.method === "GET") {
      return Response.json({ready:false, engine:"Storyboard mode", message:"Storyboard generation is available. Connect a video API to render clips."});
    }
    if (url.pathname === "/api/storyboard" && request.method === "POST") {
      try {
        const body = await request.json();
        const script = String(body.script || "").trim();
        const duration = Math.min(1800, Math.max(15, Number(body.duration) || 120));
        const style = String(body.style || "cinematic documentary").slice(0,120);
        const language = String(body.language || "Urdu").slice(0,40);
        const aspect = String(body.aspect || "16:9").slice(0,10);
        if (!script) return Response.json({error:"Please paste your script first."},{status:400});
        if (script.length > 18000) return Response.json({error:"Script is too long. Keep it under 18,000 characters."},{status:413});
        if (!env.AI) return Response.json({error:"Workers AI binding is not configured."},{status:503});
        const system = "You are a professional documentary film director and storyboard writer. Convert narration into a precise visual storyboard. Return ONLY valid JSON, no markdown, with this shape: {\"title\":\"...\",\"estimated_duration_seconds\":120,\"scenes\":[{\"scene_number\":1,\"start_time\":\"00:00\",\"end_time\":\"00:08\",\"duration_seconds\":8,\"narration\":\"exact matching excerpt from supplied script\",\"visual_description\":\"what viewers see, concrete and filmable\",\"video_prompt\":\"detailed standalone English prompt for an AI video generator; include subject, action, environment, camera movement, framing, lighting, mood and realism; no text or subtitles in image\",\"transition\":\"cut\"}]}. Cover the entire script in original order. Do not invent facts or add narration. Use natural shots, usually 5-10 seconds. Keep narration in original language. Write visual descriptions and video prompts in English. Maintain visual continuity. Avoid visible text, logos and watermarks. Respect aspect ratio. Produce 8-30 scenes depending on duration.";
        const user = "Requested duration: " + duration + " seconds. Visual style: " + style + ". Narration language: " + language + ". Aspect ratio: " + aspect + ". Script:\n\n" + script;
        const result = await env.AI.run(env.AI_MODEL || "@cf/zai-org/glm-4.7-flash", {messages:[{role:"system",content:system},{role:"user",content:user}]});
        let raw = String(result?.response || result?.output_text || result?.text || "").trim();
        raw = raw.replace(/^\x60{3}(?:json)?\s*/i,"").replace(/\s*\x60{3}$/,"");
        const first = raw.indexOf("{"), last = raw.lastIndexOf("}");
        if (first >= 0 && last > first) raw = raw.slice(first,last+1);
        let storyboard;
        try { storyboard = JSON.parse(raw); } catch { return Response.json({error:"AI returned an unreadable storyboard. Please try again.",detail:raw.slice(0,1000)},{status:502}); }
        if (!Array.isArray(storyboard.scenes) || !storyboard.scenes.length) return Response.json({error:"AI did not return any scenes."},{status:502});
        return Response.json({storyboard});
      } catch (error) { return Response.json({error:error?.message || "Storyboard generation failed."},{status:500}); }
    }
    if (url.pathname === "/api/video/animate" && request.method === "POST") {
      return Response.json({error:"Video rendering is not connected yet. The storyboard generator is ready; connect a video-generation API to render clips."},{status:503});
    }
    if (url.pathname === "/api/status" && request.method === "GET") {
      return Response.json({ provider: env.ANTHROPIC_API_KEY ? "Anthropic Claude" : "Cloudflare Workers AI", claudeConfigured: Boolean(env.ANTHROPIC_API_KEY), model: env.ANTHROPIC_API_KEY ? (env.ANTHROPIC_MODEL || "claude-sonnet-5") : (env.AI_MODEL || "@cf/zai-org/glm-4.7-flash") });
    }
    if (request.method === "POST" && url.pathname === "/api/chat") {
      try {
        const body = await request.json();
        const prompt = String(body.prompt || "").trim();
        const incoming = Array.isArray(body.messages) ? body.messages : [];
        const history = incoming
          .filter(m => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
          .slice(-12)
          .map(m => ({ role: m.role, content: m.content.slice(0, 12000) }));
        if (!prompt && !history.length) return Response.json({error:"Message is required."},{status:400});
        const system = "You are AliAI, a capable and careful AI assistant. Give accurate, useful answers. Never invent facts, sources, quotations, or actions. Clearly say when you are uncertain. Reply in the language the user uses; support Urdu script, Roman Urdu, English and Persian. For coding, explain briefly and provide complete, runnable code when appropriate. Keep conversation context from earlier messages. You are AliAI, not the Claude product.";
        const messages = [...history];
        if (prompt) messages.push({role:"user",content:prompt.slice(0,12000)});
        let answer = "";
        if (env.ANTHROPIC_API_KEY) {
          const response = await fetch("https://api.anthropic.com/v1/messages", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-api-key": env.ANTHROPIC_API_KEY,
              "anthropic-version": "2026-10-21"
            },
            body: JSON.stringify({
              model: env.ANTHROPIC_MODEL || "claude-sonnet-5",
              max_tokens: 4096,
              system,
              messages
            })
          });
          const data = await response.json();
          if (!response.ok) {
            return Response.json({error: data?.error?.message || "Claude API request failed.", provider:"Anthropic Claude"}, {status: response.status});
          }
          answer = Array.isArray(data.content) ? data.content.filter(x => x.type === "text").map(x => x.text).join("\\n") : "";
        } else {
          if (!env.AI) return Response.json({error:"No AI provider is configured. Add ANTHROPIC_API_KEY or enable Workers AI."},{status:503});
          const result = await env.AI.run(env.AI_MODEL || "@cf/zai-org/glm-4.7-flash", {
            messages: [{role:"system",content:system}, ...messages]
          });
          answer = result?.response || result?.output_text || result?.text || "";
        }
        if (!answer) return Response.json({error:"The AI model returned an empty response. Please try again."},{status:502});
        return Response.json({answer, provider: env.ANTHROPIC_API_KEY ? "Anthropic Claude" : "Cloudflare Workers AI"});
      } catch(error) {
        return Response.json({error:error?.message || "AI request failed."},{status:500});
      }
    }
    return env.ASSETS.fetch(request);
  }
};
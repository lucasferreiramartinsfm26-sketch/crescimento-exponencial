const allowedOrigin = "https://lucasferreiramartinsfm26-sketch.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (origin && origin !== allowedOrigin) return jsonResponse({ error: "Origem não autorizada." }, 403);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Método não permitido." }, 405);

  try {
    const authorization = req.headers.get("Authorization") ?? "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
    if (!token) return jsonResponse({ error: "Entre na sua conta para usar a assistente." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const geminiKey = Deno.env.get("GEMINI_API_KEY");
    if (!supabaseUrl || !anonKey || !geminiKey) return jsonResponse({ error: "A Crescimento IA ainda não está configurada." }, 503);

    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
    const authClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: userData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !userData.user) return jsonResponse({ error: "Sessão inválida. Entre novamente." }, 401);

    const body = await req.json().catch(() => null);
    if (!body || !Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > 12) {
      return jsonResponse({ error: "Envie uma conversa válida." }, 400);
    }
    const messages = body.messages.map((item: { role?: string; content?: string }) => {
      if (!["user", "assistant"].includes(item?.role || "") || typeof item.content !== "string") throw new Error("Mensagem inválida.");
      return { role: item.role === "assistant" ? "model" : "user", parts: [{ text: item.content.slice(0, 2000) }] };
    });
    const tasks = Array.isArray(body.tasks) ? body.tasks.slice(0, 80).map((task: Record<string, unknown>) => ({
      title: String(task.title || "").slice(0, 160),
      category: task.category === "Meta" ? "Meta" : "Tarefa",
      done: Boolean(task.done),
      priority: String(task.priority || "Média").slice(0, 20),
      due_date: task.due_date ? String(task.due_date).slice(0, 10) : null,
      progress: Math.max(0, Math.min(100, Number(task.progress) || 0)),
    })) : [];

    const systemPrompt = `Você é a Crescimento IA, assistente do aplicativo Crescimento Exponencial. Responda em português brasileiro, com clareza, acolhimento e foco em ações práticas. Ajude com organização de tarefas, metas, produtividade, estudos, carreira, oportunidades de renda e educação financeira básica. Use o contexto de tarefas do usuário somente para ajudá-lo a planejar; não afirme que alterou ou salvou tarefas no aplicativo. Se pedirem para criar/alterar itens, forneça um plano e explique que o usuário deve cadastrá-los na área de tarefas. Em finanças, ajude com orçamento, controle de gastos e poupança; não prometa retornos nem recomende ativos específicos como garantia. Não solicite senhas, dados bancários ou informações sensíveis. Não invente informações. Contexto atual das tarefas do usuário: ${JSON.stringify(tasks)}`;
    const payload = JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: messages,
      generationConfig: { temperature: 0.6, maxOutputTokens: 900 },
    });

    // Prioriza o modelo Flash-Lite e mantém dois modelos alternativos para contornar indisponibilidade temporária.
    const models = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.8-flash"];
    let lastStatus = 502;
    for (const model of models) {
      try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "x-goog-api-key": geminiKey, "Content-Type": "application/json" },
          body: payload,
          signal: AbortSignal.timeout(18000),
        });
        if (response.ok) {
          const result = await response.json();
          const reply = result?.candidates?.[0]?.content?.parts
            ?.map((part: { text?: string }) => typeof part.text === "string" ? part.text : "")
            .join("\n").trim();
          if (reply) return jsonResponse({ reply });
          console.error("growth-assistant empty Gemini response from", model);
          lastStatus = 502;
          continue;
        }
        const providerError = await response.text();
        lastStatus = response.status;
        console.error("growth-assistant Gemini model error:", model, response.status, providerError.slice(0, 700));
        if (![429, 500, 502, 503, 504].includes(response.status)) {
          return jsonResponse({ error: "O serviço de IA recusou a solicitação. Verifique a configuração da chave do Google." }, 502);
        }
      } catch (providerFailure) {
        lastStatus = 504;
        console.error("growth-assistant Gemini model timeout/failure:", model, String(providerFailure).slice(0, 300));
      }
    }
    return jsonResponse({ error: "A Crescimento IA está temporariamente sem disponibilidade nos modelos do Google. Tente novamente em alguns minutos." }, lastStatus === 429 ? 429 : 502);
  } catch (error) {
    console.error("growth-assistant error:", error);
    return jsonResponse({ error: "Não foi possível processar sua mensagem." }, 500);
  }
});
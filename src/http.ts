import { createHash, timingSafeEqual } from "node:crypto";
import { Hono, type Context } from "hono";
import { getSignedCookie, setSignedCookie } from "hono/cookie";
import { defineMiddleware } from "hono/handler";
import type { Agenda } from "./agenda.js";
import type { DiaSemana, Funcionamento, PedidoAgendamento } from "./tipos.js";

export interface ConfigHttp {
  senhaDono: string;
  /** Segredo para assinar o cookie de sessão. Pelo menos 32 caracteres. */
  segredoSessao: string;
}

const COOKIE = "sessao";
const DURACAO_SESSAO_SEGUNDOS = 12 * 60 * 60;
const ERROS_DE_CONFLITO = new Set([
  "Esse horário acabou de ser ocupado, escolha outro",
  "Esse horário não está mais disponível",
]);

function resumo(texto: string): Buffer {
  return createHash("sha256").update(texto).digest();
}

function senhaConfere(digitada: string, correta: string): boolean {
  return timingSafeEqual(resumo(digitada), resumo(correta));
}

async function lerJson(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    return null;
  }
}

function eObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

function lerPedido(corpo: unknown): PedidoAgendamento | null {
  if (!eObjeto(corpo)) {
    return null;
  }
  const { servicoId, data, hora, nome, whatsapp } = corpo;
  if (
    typeof servicoId !== "string" ||
    typeof data !== "string" ||
    typeof hora !== "string" ||
    typeof nome !== "string" ||
    typeof whatsapp !== "string"
  ) {
    return null;
  }
  return { servicoId, data, hora, nome, whatsapp };
}

const DIAS: readonly DiaSemana[] = [
  "seg",
  "ter",
  "qua",
  "qui",
  "sex",
  "sab",
  "dom",
];

function lerFuncionamento(corpo: unknown): Funcionamento | null {
  if (!eObjeto(corpo)) {
    return null;
  }
  const semana: Funcionamento = {};
  for (const [chave, valor] of Object.entries(corpo)) {
    const dia = DIAS.find((d) => d === chave);
    if (dia === undefined) {
      return null;
    }
    if (valor === null) {
      semana[dia] = null;
      continue;
    }
    if (
      !eObjeto(valor) ||
      typeof valor.abre !== "string" ||
      typeof valor.fecha !== "string"
    ) {
      return null;
    }
    semana[dia] = { abre: valor.abre, fecha: valor.fecha };
  }
  return semana;
}

export function criarApp(agenda: Agenda, config: ConfigHttp): Hono {
  if (config.segredoSessao.length < 32) {
    throw new Error("segredoSessao precisa ter pelo menos 32 caracteres");
  }
  const app = new Hono();

  async function logado(c: Context): Promise<boolean> {
    const valor = await getSignedCookie(c, config.segredoSessao, COOKIE);
    if (typeof valor !== "string") {
      return false;
    }
    const [quem, expira] = valor.split(":");
    return quem === "dono" && Number(expira) > Date.now();
  }

  // ---------- Público ----------

  app.get("/api/publico/servicos", (c) =>
    c.json(
      agenda.listarServicos().map(({ id, nome, duracaoMinutos, rotulo }) => ({
        id,
        nome,
        duracaoMinutos,
        rotulo,
      })),
    ),
  );

  app.get("/api/publico/horarios", (c) => {
    const servico = c.req.query("servico") ?? "";
    const data = c.req.query("data") ?? "";
    return c.json(agenda.horariosDoDia(servico, data));
  });

  app.post("/api/publico/agendamentos", async (c) => {
    const pedido = lerPedido(await lerJson(c));
    if (pedido === null) {
      return c.json({ erro: "Pedido inválido" }, 400);
    }
    const r = await agenda.agendar(pedido);
    if (r.ok) {
      return c.json(r.valor, 201);
    }
    return c.json({ erro: r.erro }, ERROS_DE_CONFLITO.has(r.erro) ? 409 : 400);
  });

  app.post("/api/publico/cancelar/:codigo", async (c) => {
    const r = await agenda.cancelarPeloLink(c.req.param("codigo"));
    if (r.ok) {
      return c.json({ mensagem: r.valor });
    }
    return c.json({ erro: r.erro }, r.erro === "Link inválido" ? 404 : 409);
  });

  // ---------- Login ----------

  app.get("/login", (c) =>
    c.html(
      `<!doctype html><meta charset="utf-8"><title>Entrar</title><h1>Painel do estabelecimento</h1><p>Entre com a senha do painel.</p>`,
    ),
  );

  app.post("/login", async (c) => {
    const corpo = await lerJson(c);
    const senha = eObjeto(corpo) ? corpo.senha : undefined;
    if (typeof senha !== "string" || !senhaConfere(senha, config.senhaDono)) {
      return c.json({ erro: "Senha incorreta" }, 401);
    }
    const expira = Date.now() + DURACAO_SESSAO_SEGUNDOS * 1000;
    await setSignedCookie(
      c,
      COOKIE,
      `dono:${String(expira)}`,
      config.segredoSessao,
      {
        httpOnly: true,
        secure: true,
        sameSite: "Strict",
        path: "/",
        maxAge: DURACAO_SESSAO_SEGUNDOS,
      },
    );
    return c.json({ ok: true });
  });

  // ---------- Painel (exige login) ----------

  const exigirLoginNaPagina = defineMiddleware(async (c, seguir) => {
    if (!(await logado(c))) {
      return c.redirect("/login", 302);
    }
    await seguir();
    return undefined;
  });

  const exigirLoginNaApi = defineMiddleware(async (c, seguir) => {
    if (!(await logado(c))) {
      return c.json({ erro: "Faça login" }, 401);
    }
    await seguir();
    return undefined;
  });

  app.use("/painel", exigirLoginNaPagina);
  app.use("/api/painel/*", exigirLoginNaApi);

  app.get("/painel", (c) =>
    c.html(
      `<!doctype html><meta charset="utf-8"><title>Painel</title><h1>Painel</h1>`,
    ),
  );

  app.get("/api/painel/agenda", (c) =>
    c.json(agenda.agendaDoDia(c.req.query("data") ?? "")),
  );

  app.post("/api/painel/servicos", async (c) => {
    const corpo = await lerJson(c);
    if (!eObjeto(corpo)) {
      return c.json({ erro: "Pedido inválido" }, 400);
    }
    const { nome, duracaoMinutos } = corpo;
    if (typeof nome !== "string" || typeof duracaoMinutos !== "number") {
      return c.json({ erro: "Pedido inválido" }, 400);
    }
    const r = agenda.cadastrarServico(nome, duracaoMinutos);
    return r.ok ? c.json(r.valor, 201) : c.json({ erro: r.erro }, 400);
  });

  app.put("/api/painel/funcionamento", async (c) => {
    const semana = lerFuncionamento(await lerJson(c));
    if (semana === null) {
      return c.json({ erro: "Pedido inválido" }, 400);
    }
    const r = agenda.definirFuncionamento(semana);
    return r.ok ? c.json({ ok: true }) : c.json({ erro: r.erro }, 400);
  });

  app.post("/api/painel/bloqueios", async (c) => {
    const corpo = await lerJson(c);
    const data = eObjeto(corpo) ? corpo.data : undefined;
    if (typeof data !== "string") {
      return c.json({ erro: "Pedido inválido" }, 400);
    }
    const r = agenda.bloquearDia(data);
    return r.ok ? c.json({ ok: true }) : c.json({ erro: r.erro }, 400);
  });

  app.get("/api/painel/falhas", (c) => c.json(agenda.mensagensComFalha()));

  app.post("/api/painel/agendamentos/:id/cancelar", async (c) => {
    const r = await agenda.cancelarPeloDono(c.req.param("id"));
    return r.ok ? c.json({ ok: true }) : c.json({ erro: r.erro }, 404);
  });

  return app;
}

import { afterEach, describe, expect, test, vi } from "vitest";
import { criarApp } from "../src/http.js";
import { criarCenario, marcar, servico } from "./ajuda.js";

const CONFIG = { senhaDono: "senha-do-ze", segredoSessao: "x".repeat(32) };

async function cenarioHttp() {
  const cenario = criarCenario();
  const corte = servico(cenario.agenda, "Corte", 30);
  await marcar(
    cenario.agenda,
    corte,
    "2026-12-21",
    "15:00",
    "11911111111",
    "Ana Segredo",
  );
  const app = criarApp(cenario.agenda, CONFIG);
  return { ...cenario, corte, app };
}

async function entrar(app: Awaited<ReturnType<typeof cenarioHttp>>["app"]) {
  const r = await app.request("/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ senha: CONFIG.senhaDono }),
  });
  expect(r.status).toBe(200);
  const cookie = r.headers.get("set-cookie");
  if (cookie === null) {
    throw new Error("login sem cookie");
  }
  return cookie.split(";")[0] ?? "";
}

describe("Painel do dono e segurança", () => {
  test("C35 — agenda do dia: ativos em ordem e cancelados separados", async () => {
    const { agenda } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    const b = await marcar(
      agenda,
      corte,
      "2026-12-21",
      "14:00",
      "11911111111",
      "Bia",
    );
    const a = await marcar(
      agenda,
      corte,
      "2026-12-21",
      "09:00",
      "11922222222",
      "Ana",
    );
    const c = await marcar(
      agenda,
      corte,
      "2026-12-21",
      "16:30",
      "11933333333",
      "Caio",
    );
    const d = await marcar(
      agenda,
      corte,
      "2026-12-21",
      "11:00",
      "11944444444",
      "Duda",
    );
    await marcar(
      agenda,
      corte,
      "2026-12-22",
      "09:00",
      "11955555555",
      "Outro dia",
    );
    await agenda.cancelarPeloDono(d);
    const dia = agenda.agendaDoDia("2026-12-21");
    expect(dia.ativos.map((x) => [x.id, x.hora])).toEqual([
      [a, "09:00"],
      [b, "14:00"],
      [c, "16:30"],
    ]);
    expect(dia.cancelados.map((x) => x.id)).toEqual([d]);
    expect(dia.ativos[0]).toMatchObject({
      servico: "Corte",
      cliente: "Ana",
      whatsapp: "+5511922222222",
    });
  });

  test("C36 — painel sem login manda para a tela de login", async () => {
    const { app } = await cenarioHttp();
    const pagina = await app.request("/painel");
    expect(pagina.status).toBe(302);
    expect(pagina.headers.get("location")).toBe("/login");

    for (const caminho of [
      "/api/painel/agenda?data=2026-12-21",
      "/api/painel/falhas",
    ]) {
      const r = await app.request(caminho);
      expect(r.status).toBe(401);
      expect(await r.text()).not.toContain("Ana Segredo");
    }
    const cancelar = await app.request("/api/painel/agendamentos/x/cancelar", {
      method: "POST",
    });
    expect(cancelar.status).toBe(401);
  });

  test("C36 — senha errada ou cookie forjado não entram", async () => {
    const { app } = await cenarioHttp();
    const errada = await app.request("/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ senha: "chute" }),
    });
    expect(errada.status).toBe(401);
    expect(errada.headers.get("set-cookie")).toBeNull();

    const forjado = await app.request("/api/painel/agenda?data=2026-12-21", {
      headers: { cookie: "sessao=dono" },
    });
    expect(forjado.status).toBe(401);
  });

  test("C36 — com login, o painel mostra a agenda", async () => {
    const { app } = await cenarioHttp();
    const cookie = await entrar(app);
    const r = await app.request("/api/painel/agenda?data=2026-12-21", {
      headers: { cookie },
    });
    expect(r.status).toBe(200);
    expect(await r.text()).toContain("Ana Segredo");
  });

  test("C37 — link público só mostra horários, nunca dados de clientes", async () => {
    const { app, corte } = await cenarioHttp();
    const respostas = [
      await app.request("/api/publico/servicos"),
      await app.request(
        `/api/publico/horarios?servico=${corte}&data=2026-12-21`,
      ),
    ];
    for (const r of respostas) {
      expect(r.status).toBe(200);
      const corpo = await r.text();
      expect(corpo).not.toContain("Ana Segredo");
      expect(corpo).not.toContain("11911111111");
      expect(corpo).not.toContain("cancelar/");
    }
    const horarios = (await (
      await app.request(
        `/api/publico/horarios?servico=${corte}&data=2026-12-21`,
      )
    ).json()) as { horarios: string[] };
    expect(horarios.horarios).not.toContain("15:00");
  });

  test("C37 — agendar pela API pública devolve só os dados do próprio cliente", async () => {
    const { app, corte } = await cenarioHttp();
    const r = await app.request("/api/publico/agendamentos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        servicoId: corte,
        data: "2026-12-21",
        hora: "15:00",
        nome: "Intruso",
        whatsapp: "11977777777",
      }),
    });
    expect(r.status).toBe(409);
    expect(await r.text()).not.toContain("Ana Segredo");
  });

  test("C20 — pela API, dois pedidos juntos: um 201 e um 409", async () => {
    const { app, corte } = await cenarioHttp();
    const pedir = (whatsapp: string) =>
      app.request("/api/publico/agendamentos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          servicoId: corte,
          data: "2026-12-21",
          hora: "10:00",
          nome: "Cliente",
          whatsapp,
        }),
      });
    const status = (
      await Promise.all([pedir("11981111111"), pedir("11982222222")])
    )
      .map((r) => r.status)
      .sort();
    expect(status).toEqual([201, 409]);
  });

  test("C18 — pela API, corpo inválido dá 400 sem travar", async () => {
    const { app } = await cenarioHttp();
    for (const body of ["não é json", JSON.stringify({ nome: 1 })]) {
      const r = await app.request("/api/publico/agendamentos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
      });
      expect(r.status).toBe(400);
    }
  });

  test("C31 — cancelar pela API com link inválido dá 404", async () => {
    const { app } = await cenarioHttp();
    const r = await app.request("/api/publico/cancelar/inventado", {
      method: "POST",
    });
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ erro: "Link inválido" });
  });

  test("C01/C05/C07 — dono configura serviço, horário e bloqueio pelo painel", async () => {
    const { app } = await cenarioHttp();
    const semLogin = await app.request("/api/painel/servicos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nome: "Barba", duracaoMinutos: 20 }),
    });
    expect(semLogin.status).toBe(401);

    const cookie = await entrar(app);
    const json = { "content-type": "application/json", cookie };
    const novo = await app.request("/api/painel/servicos", {
      method: "POST",
      headers: json,
      body: JSON.stringify({ nome: "Barba", duracaoMinutos: 20 }),
    });
    expect(novo.status).toBe(201);
    const { id } = (await novo.json()) as { id: string };

    const invalido = await app.request("/api/painel/servicos", {
      method: "POST",
      headers: json,
      body: JSON.stringify({ nome: "Barba", duracaoMinutos: 0 }),
    });
    expect(invalido.status).toBe(400);

    const horario = await app.request("/api/painel/funcionamento", {
      method: "PUT",
      headers: json,
      body: JSON.stringify({ seg: { abre: "09:00", fecha: "10:00" } }),
    });
    expect(horario.status).toBe(200);
    const bloqueio = await app.request("/api/painel/bloqueios", {
      method: "POST",
      headers: json,
      body: JSON.stringify({ data: "2026-12-28" }),
    });
    expect(bloqueio.status).toBe(200);

    const dia21 = (await (
      await app.request(`/api/publico/horarios?servico=${id}&data=2026-12-21`)
    ).json()) as { horarios: string[] };
    expect(dia21.horarios).toEqual(["09:00", "09:30"]);
    const dia28 = (await (
      await app.request(`/api/publico/horarios?servico=${id}&data=2026-12-28`)
    ).json()) as { situacao: string };
    expect(dia28.situacao).toBe("bloqueado");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("C36 — sessão expirada ou assinada com outro segredo não entra", async () => {
    const { app, agenda } = await cenarioHttp();
    const outroApp = criarApp(agenda, {
      senhaDono: CONFIG.senhaDono,
      segredoSessao: "z".repeat(32),
    });
    const cookieDeOutro = await entrar(outroApp);
    const r = await app.request("/api/painel/agenda?data=2026-12-21", {
      headers: { cookie: cookieDeOutro },
    });
    expect(r.status).toBe(401);

    vi.useFakeTimers({ toFake: ["Date"] });
    const cookie = await entrar(app);
    vi.setSystemTime(Date.now() + 13 * 60 * 60 * 1000);
    const expirado = await app.request("/api/painel/agenda?data=2026-12-21", {
      headers: { cookie },
    });
    expect(expirado.status).toBe(401);
  });

  test("C40 — depois de 5 senhas erradas, nem a certa entra por 15 minutos", async () => {
    const { app } = await cenarioHttp();
    const tentar = (senha: string) =>
      app.request("/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ senha }),
      });
    for (let i = 0; i < 5; i++) {
      expect((await tentar("chute")).status).toBe(401);
    }
    const bloqueado = await tentar(CONFIG.senhaDono);
    expect(bloqueado.status).toBe(429);
    expect(await bloqueado.json()).toEqual({
      erro: "Muitas tentativas. Tente de novo em 15 minutos",
    });
    expect(bloqueado.headers.get("set-cookie")).toBeNull();
  });

  test("C41 — abrir o link do WhatsApp mostra a confirmação e não cancela", async () => {
    const { app, agenda, carteiro } = await cenarioHttp();
    const link =
      /https:\/\/agenda\.exemplo\.com(\/cancelar\/[A-Za-z0-9_-]+)/.exec(
        carteiro.enviadas[0]?.texto ?? "",
      )?.[1];
    if (link === undefined) {
      expect.fail("mensagem sem link de cancelamento");
    }
    const pagina = await app.request(link);
    expect(pagina.status).toBe(200);
    const html = await pagina.text();
    expect(html).toContain("Confirmar cancelamento");
    expect(html).toContain("Corte");
    expect(html).toContain("21/12/2026");
    expect(html).toContain("15:00");
    expect(agenda.agendaDoDia("2026-12-21").ativos).toHaveLength(1);

    const confirmar = await app.request(link, { method: "POST" });
    expect(confirmar.status).toBe(200);
    expect(await confirmar.text()).toContain("Seu horário foi cancelado");
    expect(agenda.agendaDoDia("2026-12-21").ativos).toHaveLength(0);

    const deNovo = await app.request(link);
    expect(await deNovo.text()).toContain("Este horário já foi cancelado");
    expect(await (await app.request("/cancelar/inventado")).text()).toContain(
      "Link inválido",
    );
  });

  test("C41 — nome com caracteres de HTML não vira código na página", async () => {
    const { app, agenda, carteiro } = await cenarioHttp();
    const corte = agenda.listarServicos()[0]?.id ?? "";
    await marcar(
      agenda,
      corte,
      "2026-12-22",
      "10:00",
      "11955555555",
      "<b>Zé</b>",
    );
    const link =
      /\/cancelar\/[A-Za-z0-9_-]+/.exec(
        carteiro.enviadas.at(-1)?.texto ?? "",
      )?.[0] ?? "";
    const html = await (await app.request(link)).text();
    expect(html).not.toContain("<b>Zé</b>");
  });

  test("C42 — 11º agendamento na mesma hora, do mesmo endereço, é recusado", async () => {
    const { app, corte } = await cenarioHttp();
    const pedir = (i: number) =>
      app.request("/api/publico/agendamentos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          servicoId: corte,
          data: "2026-12-23",
          hora: `${String(9 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 === 0 ? "00" : "30"}`,
          nome: "Cliente",
          whatsapp: `1198${String(1000000 + i)}`,
        }),
      });
    for (let i = 0; i < 10; i++) {
      expect((await pedir(i)).status).toBe(201);
    }
    const r = await pedir(10);
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({
      erro: "Muitos agendamentos seguidos. Tente mais tarde",
    });
  });
});

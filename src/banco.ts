import { DatabaseSync, type SQLOutputValue } from "node:sqlite";

export type Linha = Record<string, SQLOutputValue>;

export function abrirBanco(caminho: string): DatabaseSync {
  const banco = new DatabaseSync(caminho);
  banco.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS servicos (
      id TEXT PRIMARY KEY,
      nome TEXT NOT NULL,
      duracao INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS funcionamento (
      dia TEXT PRIMARY KEY,
      abre INTEGER NOT NULL,
      fecha INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS bloqueios (
      data TEXT PRIMARY KEY
    );
    CREATE TABLE IF NOT EXISTS agendamentos (
      id TEXT PRIMARY KEY,
      servico_id TEXT NOT NULL REFERENCES servicos(id),
      inicio INTEGER NOT NULL,
      fim INTEGER NOT NULL,
      nome TEXT NOT NULL,
      whatsapp TEXT NOT NULL,
      codigo TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL CHECK (status IN ('ativo', 'cancelado'))
    );
    CREATE INDEX IF NOT EXISTS agendamentos_inicio ON agendamentos (inicio);
    CREATE INDEX IF NOT EXISTS agendamentos_whatsapp ON agendamentos (whatsapp);
    CREATE TABLE IF NOT EXISTS mensagens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agendamento_id TEXT NOT NULL REFERENCES agendamentos(id),
      tipo TEXT NOT NULL,
      para TEXT NOT NULL,
      texto TEXT NOT NULL,
      enviar_em INTEGER NOT NULL,
      proxima INTEGER NOT NULL,
      tentativas INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL
        CHECK (status IN ('pendente', 'enviando', 'enviada', 'falhou', 'descartada'))
    );
    CREATE INDEX IF NOT EXISTS mensagens_pendentes ON mensagens (status, proxima);
  `);
  // Uma mensagem que estava "enviando" quando o programa parou pode ou não ter
  // saído. Para nunca mandar duas vezes, ela vai para "falhou" e aparece no
  // painel do dono.
  banco.exec(
    "UPDATE mensagens SET status = 'falhou' WHERE status = 'enviando'",
  );
  return banco;
}

export function texto(linha: Linha, coluna: string): string {
  const valor = linha[coluna];
  if (typeof valor !== "string") {
    throw new Error(`Coluna ${coluna} não é texto`);
  }
  return valor;
}

export function numero(linha: Linha, coluna: string): number {
  const valor = linha[coluna];
  if (typeof valor === "bigint") {
    return Number(valor);
  }
  if (typeof valor !== "number") {
    throw new Error(`Coluna ${coluna} não é número`);
  }
  return valor;
}

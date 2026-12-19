import { DatabaseSync, type SQLOutputValue } from "node:sqlite";

export type Linha = Record<string, SQLOutputValue>;

export function abrirBanco(caminho: string): DatabaseSync {
  const banco = new DatabaseSync(caminho);
  banco.exec(`
    PRAGMA busy_timeout = 5000;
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
  migrar(banco);
  // Uma mensagem que estava "enviando" quando o programa parou pode ou não ter
  // saído. Para nunca mandar duas vezes, ela vai para "falhou" e aparece no
  // painel do dono.
  banco.exec(
    "UPDATE mensagens SET status = 'falhou' WHERE status = 'enviando'",
  );
  return banco;
}

/**
 * Atualiza bancos criados por versões anteriores. Cada passo roda uma vez só
 * (o número da versão fica em PRAGMA user_version).
 */
function migrar(banco: DatabaseSync): void {
  const linha = banco.prepare("PRAGMA user_version").get();
  const versao = linha === undefined ? 0 : numero(linha, "user_version");
  if (versao < 2) {
    // Pagamento por Pix: preço do serviço, reserva aguardando pagamento,
    // devolução e valores dos modelos de WhatsApp.
    banco.exec("PRAGMA foreign_keys = OFF");
    banco.exec("BEGIN IMMEDIATE");
    try {
      // Relê dentro da transação: outro processo pode ter migrado agora.
      const atual = banco.prepare("PRAGMA user_version").get();
      if (atual !== undefined && numero(atual, "user_version") >= 2) {
        banco.exec("COMMIT");
        return;
      }
      banco.exec(`
        ALTER TABLE servicos ADD COLUMN preco INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE mensagens ADD COLUMN parametros TEXT NOT NULL DEFAULT '[]';
        CREATE TABLE agendamentos_novo (
          id TEXT PRIMARY KEY,
          servico_id TEXT NOT NULL REFERENCES servicos(id),
          inicio INTEGER NOT NULL,
          fim INTEGER NOT NULL,
          nome TEXT NOT NULL,
          whatsapp TEXT NOT NULL,
          codigo TEXT NOT NULL UNIQUE,
          status TEXT NOT NULL
            CHECK (status IN ('aguardando', 'ativo', 'cancelado', 'expirado')),
          preco INTEGER NOT NULL DEFAULT 0,
          pago INTEGER NOT NULL DEFAULT 0,
          cobranca_id TEXT UNIQUE,
          copia_e_cola TEXT,
          qr_code TEXT,
          expira_em INTEGER,
          revisao TEXT,
          devolucao TEXT NOT NULL DEFAULT 'nenhuma'
            CHECK (devolucao IN ('nenhuma', 'feita', 'pendente'))
        );
        INSERT INTO agendamentos_novo
          (id, servico_id, inicio, fim, nome, whatsapp, codigo, status)
          SELECT id, servico_id, inicio, fim, nome, whatsapp, codigo, status
          FROM agendamentos;
        DROP TABLE agendamentos;
        ALTER TABLE agendamentos_novo RENAME TO agendamentos;
        CREATE INDEX agendamentos_inicio ON agendamentos (inicio);
        CREATE INDEX agendamentos_whatsapp ON agendamentos (whatsapp);
        CREATE TABLE eventos_pagamento (id TEXT PRIMARY KEY);
        PRAGMA user_version = 2;
      `);
      banco.exec("COMMIT");
    } catch (erro) {
      banco.exec("ROLLBACK");
      throw erro;
    } finally {
      banco.exec("PRAGMA foreign_keys = ON");
    }
  }
}

export function texto(linha: Linha, coluna: string): string {
  const valor = linha[coluna];
  if (typeof valor !== "string") {
    throw new Error(`Coluna ${coluna} não é texto`);
  }
  return valor;
}

export function textoOuNulo(linha: Linha, coluna: string): string | null {
  const valor = linha[coluna];
  return valor === null || valor === undefined ? null : texto(linha, coluna);
}

export function numeroOuNulo(linha: Linha, coluna: string): number | null {
  const valor = linha[coluna];
  return valor === null || valor === undefined ? null : numero(linha, coluna);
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

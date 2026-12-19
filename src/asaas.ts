import { DateTime } from "luxon";
import type {
  AvisoDePagamento,
  Cobrador,
  CobrancaPix,
  PedidoCobranca,
} from "./tipos.js";

export interface ConfigAsaas {
  /** Chave de API do Asaas (fica só em variável de ambiente). */
  chave: string;
  /** https://api-sandbox.asaas.com/v3 (teste) ou https://api.asaas.com/v3 */
  urlBase: string;
  /** Cliente do Asaas em nome de quem as cobranças são criadas. */
  clienteId: string;
  buscar?: typeof fetch;
}

const FUSO = "America/Sao_Paulo";

export class CobradorAsaas implements Cobrador {
  private readonly urlBase: string;
  private readonly buscar: typeof fetch;

  constructor(private readonly config: ConfigAsaas) {
    this.urlBase = config.urlBase.replace(/\/+$/, "");
    this.buscar = config.buscar ?? fetch;
  }

  async criarCobranca(pedido: PedidoCobranca): Promise<CobrancaPix> {
    const vencimento = DateTime.fromJSDate(pedido.expiraEm, {
      zone: FUSO,
    }).toISODate();
    const criada = await this.chamar("POST", "/payments", {
      customer: this.config.clienteId,
      billingType: "PIX",
      value: pedido.valorCentavos / 100,
      dueDate: vencimento,
      description: pedido.descricao,
      externalReference: pedido.referencia,
    });
    const id = textoDe(criada, "id");
    if (id === null) {
      throw new Error("Asaas não devolveu o id da cobrança");
    }
    const qr = await this.chamar(
      "GET",
      `/payments/${encodeURIComponent(id)}/pixQrCode`,
    );
    const copiaECola = textoDe(qr, "payload");
    const imagem = textoDe(qr, "encodedImage");
    if (copiaECola === null || imagem === null) {
      throw new Error("Asaas não devolveu o QR Code do Pix");
    }
    return { id, copiaECola, qrCodeBase64: imagem };
  }

  async devolver(cobrancaId: string): Promise<void> {
    await this.chamar(
      "POST",
      `/payments/${encodeURIComponent(cobrancaId)}/refund`,
      {},
    );
  }

  async cancelar(cobrancaId: string): Promise<void> {
    await this.chamar("DELETE", `/payments/${encodeURIComponent(cobrancaId)}`);
  }

  private async chamar(
    metodo: "GET" | "POST" | "DELETE",
    caminho: string,
    corpo?: unknown,
  ): Promise<unknown> {
    const resposta = await this.buscar(`${this.urlBase}${caminho}`, {
      method: metodo,
      headers: {
        access_token: this.config.chave,
        "content-type": "application/json",
        "user-agent": "AgendaZap/1.0",
      },
      ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!resposta.ok) {
      // Só o código HTTP: a resposta e a chave nunca vão para o erro.
      throw new Error(
        `Asaas recusou o pedido: HTTP ${String(resposta.status)}`,
      );
    }
    return (await resposta.json()) as unknown;
  }
}

function textoDe(obj: unknown, campo: string): string | null {
  if (typeof obj !== "object" || obj === null) {
    return null;
  }
  const v = (obj as Record<string, unknown>)[campo];
  return typeof v === "string" && v !== "" ? v : null;
}

/** Lê o corpo de um aviso (webhook) do Asaas. null = não é pagamento recebido. */
export function lerAvisoAsaas(corpo: unknown): AvisoDePagamento | null {
  if (typeof corpo !== "object" || corpo === null) {
    return null;
  }
  const c = corpo as Record<string, unknown>;
  if (c.event !== "PAYMENT_RECEIVED" && c.event !== "PAYMENT_CONFIRMED") {
    return null;
  }
  const eventoId = textoDe(c, "id");
  const pagamento = c.payment;
  const cobrancaId = textoDe(pagamento, "id");
  if (eventoId === null || cobrancaId === null) {
    return null;
  }
  const valor = (pagamento as Record<string, unknown>).value;
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor <= 0) {
    return null;
  }
  return { eventoId, cobrancaId, valorCentavos: Math.round(valor * 100) };
}

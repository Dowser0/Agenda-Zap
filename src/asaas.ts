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

export class CobradorAsaas implements Cobrador {
  constructor(private readonly _config: ConfigAsaas) {}

  criarCobranca(_pedido: PedidoCobranca): Promise<CobrancaPix> {
    throw new Error("não implementado");
  }

  devolver(_cobrancaId: string): Promise<void> {
    throw new Error("não implementado");
  }
}

/** Lê o corpo de um aviso (webhook) do Asaas. null = não é pagamento recebido. */
export function lerAvisoAsaas(_corpo: unknown): AvisoDePagamento | null {
  throw new Error("não implementado");
}

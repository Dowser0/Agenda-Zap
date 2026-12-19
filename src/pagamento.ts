import type { Cobrador, CobrancaPix, PedidoCobranca } from "./tipos.js";

/** Pix de mentira, para usar o sistema no computador sem conta no Asaas. */
export class CobradorSimulado implements Cobrador {
  criarCobranca(_pedido: PedidoCobranca): Promise<CobrancaPix> {
    throw new Error("não implementado");
  }

  devolver(_cobrancaId: string): Promise<void> {
    throw new Error("não implementado");
  }
}

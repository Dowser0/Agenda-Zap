import type { Carteiro, MensagemWhatsApp } from "./tipos.js";

export interface ConfigWhatsApp {
  /** ID do número na WhatsApp Cloud API (Meta). */
  idDoNumero: string;
  token: string;
  versaoApi?: string;
  /** Para testes: substitui o fetch de verdade. */
  buscar?: typeof fetch;
}

/**
 * Envia mensagens pela WhatsApp Cloud API.
 *
 * Atenção: fora da janela de 24 horas após o cliente escrever, a Meta só
 * aceita mensagens de modelo (template) aprovado. Lembretes vão precisar de
 * modelos aprovados antes de ir para produção.
 */
export class CarteiroWhatsApp implements Carteiro {
  constructor(private readonly config: ConfigWhatsApp) {}

  async enviar(para: string, mensagem: MensagemWhatsApp): Promise<void> {
    const texto = mensagem.texto;
    const versao = this.config.versaoApi ?? "v23.0";
    const resposta = await fetch(
      `https://graph.facebook.com/${versao}/${encodeURIComponent(this.config.idDoNumero)}/messages`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.config.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: para.replace(/^\+/, ""),
          type: "text",
          text: { body: texto },
        }),
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!resposta.ok) {
      throw new Error(
        `WhatsApp recusou a mensagem: HTTP ${String(resposta.status)}`,
      );
    }
  }
}

/** Para desenvolvimento: só mostra as mensagens no terminal. */
export class CarteiroDeTerminal implements Carteiro {
  enviar(para: string, mensagem: MensagemWhatsApp): Promise<void> {
    console.log(`[WhatsApp para ${para}] ${mensagem.texto}`);
    return Promise.resolve();
  }
}

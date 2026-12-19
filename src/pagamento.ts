import { randomBytes } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import type { Cobrador, CobrancaPix, PedidoCobranca } from "./tipos.js";

/** Pix de mentira, para usar o sistema no computador sem conta no Asaas. */
export class CobradorSimulado implements Cobrador {
  criarCobranca(pedido: PedidoCobranca): Promise<CobrancaPix> {
    const id = `sim_${randomBytes(8).toString("hex")}`;
    return Promise.resolve({
      id,
      copiaECola: `PIX-SIMULADO-${id}-${String(pedido.valorCentavos)}`,
      qrCodeBase64: desenhoDeQrCode(id),
    });
  }

  devolver(_cobrancaId: string): Promise<void> {
    return Promise.resolve();
  }
}

/**
 * Desenha uma imagem PNG que parece um QR Code (não dá para ler com o
 * celular: é só para a tela de teste ficar parecida com a de verdade).
 */
function desenhoDeQrCode(semente: string): string {
  const lado = 25;
  const escala = 8;
  const px = lado * escala;
  const bits = new Uint8Array(lado * lado);
  let h = 2166136261;
  for (const ch of semente) {
    h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  }
  for (let i = 0; i < bits.length; i++) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    bits[i] = (h >>> 7) & 1;
  }
  const marcador = (x0: number, y0: number) => {
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        const borda = x === 0 || y === 0 || x === 6 || y === 6;
        const miolo = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        bits[(y0 + y) * lado + x0 + x] = borda || miolo ? 1 : 0;
      }
    }
  };
  marcador(0, 0);
  marcador(lado - 7, 0);
  marcador(0, lado - 7);

  const linhas = Buffer.alloc(px * (px + 1));
  for (let y = 0; y < px; y++) {
    linhas[y * (px + 1)] = 0;
    for (let x = 0; x < px; x++) {
      const escuro =
        bits[Math.floor(y / escala) * lado + Math.floor(x / escala)];
      linhas[y * (px + 1) + 1 + x] = escuro === 1 ? 0 : 255;
    }
  }
  const cabecalho = Buffer.alloc(13);
  cabecalho.writeUInt32BE(px, 0);
  cabecalho.writeUInt32BE(px, 4);
  cabecalho[8] = 8; // 8 bits
  cabecalho[9] = 0; // tons de cinza
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pedaco("IHDR", cabecalho),
    pedaco("IDAT", deflateSync(linhas)),
    pedaco("IEND", Buffer.alloc(0)),
  ]);
  return png.toString("base64");
}

function pedaco(tipo: string, dados: Buffer): Buffer {
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, "ascii"), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tamanho, corpo, crc]);
}

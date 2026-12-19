# Agenda Zap

Agendamento por link com lembretes automáticos por WhatsApp para pequenos negócios (barbearias, salões).

- O que o programa deve fazer está em [`CASOS.md`](CASOS.md) (casos "dado isso, espero aquilo").
- As verificações automáticas estão explicadas em [`VERIFICACOES.md`](VERIFICACOES.md).

## Rodar

```sh
npm ci
npm run verificar   # tipos, linter, formatação e testes
NEGOCIO_NOME="Barbearia do Zé" NEGOCIO_TELEFONE="+5511933334444" \
URL_BASE="http://localhost:3000" SENHA_DONO="troque-isto" \
SEGREDO_SESSAO="uma-frase-aleatoria-com-pelo-menos-32-caracteres" \
npm run iniciar
```

### Variáveis de ambiente

| Variável                                  | Para quê                                                                                                               |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `MODO_TESTE=sim`                          | Pix simulado e botão "Simular pagamento". Usado quando não há chave do Asaas.                                          |
| `ASAAS_CHAVE`                             | Chave de API do Asaas (Pix de verdade).                                                                                |
| `ASAAS_URL`                               | `https://api-sandbox.asaas.com/v3` (teste, padrão) ou `https://api.asaas.com/v3` (produção).                           |
| `ASAAS_CLIENTE_ID`                        | Cliente do Asaas (`cus_...`) em nome de quem as cobranças são criadas, para o cliente final não precisar informar CPF. |
| `ASAAS_TOKEN_WEBHOOK`                     | Token (32+ caracteres) que você define no webhook do Asaas apontando para `URL_BASE/api/pagamentos/asaas`.             |
| `WHATSAPP_ID_DO_NUMERO`, `WHATSAPP_TOKEN` | WhatsApp Cloud API (Meta). Sem elas, as mensagens só aparecem no terminal.                                             |
| `WHATSAPP_BARBEIRO`                       | Número do barbeiro, que recebe os avisos de novos agendamentos e cancelamentos.                                        |

Sem `ASAAS_CHAVE` e sem `MODO_TESTE=sim`, o servidor não sobe (para não aceitar agendamento pago sem Pix).
As mensagens usam os modelos de [`MODELOS-WHATSAPP.md`](MODELOS-WHATSAPP.md), que precisam ser aprovados pela Meta.

## API

Página do link de cancelamento: `GET /cancelar/:codigo` (mostra os dados e o botão) e `POST /cancelar/:codigo` (cancela).

Pública: `GET /api/publico/servicos`, `GET /api/publico/horarios?servico=&data=`, `POST /api/publico/agendamentos`, `POST /api/publico/cancelar/:codigo`.

Painel (exige `POST /login`): `GET /api/painel/agenda?data=`, `GET /api/painel/falhas`, `POST /api/painel/servicos`, `PUT /api/painel/funcionamento`, `POST /api/painel/bloqueios`, `POST /api/painel/agendamentos/:id/cancelar`.

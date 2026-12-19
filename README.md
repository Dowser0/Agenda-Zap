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

Sem `WHATSAPP_ID_DO_NUMERO` e `WHATSAPP_TOKEN`, as mensagens só aparecem no terminal.
Com elas, saem pela WhatsApp Cloud API. Para lembretes em produção, a Meta exige modelos de mensagem aprovados.

## API

Página do link de cancelamento: `GET /cancelar/:codigo` (mostra os dados e o botão) e `POST /cancelar/:codigo` (cancela).

Pública: `GET /api/publico/servicos`, `GET /api/publico/horarios?servico=&data=`, `POST /api/publico/agendamentos`, `POST /api/publico/cancelar/:codigo`.

Painel (exige `POST /login`): `GET /api/painel/agenda?data=`, `GET /api/painel/falhas`, `POST /api/painel/servicos`, `PUT /api/painel/funcionamento`, `POST /api/painel/bloqueios`, `POST /api/painel/agendamentos/:id/cancelar`.

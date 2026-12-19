# Modelos de mensagem do WhatsApp (para aprovar na Meta)

Mensagens que a empresa manda primeiro (confirmação, lembrete, aviso ao barbeiro) só saem pela API oficial se usarem um **modelo aprovado** pela Meta.
Cadastre cada modelo abaixo no Gerenciador do WhatsApp (WhatsApp Manager → Modelos de mensagem), com:

- **Categoria:** Utilidade (utility)
- **Idioma:** Português (BR) — `pt_BR`
- **Nome:** exatamente o do título de cada modelo abaixo (o sistema procura por ele)
- **Corpo:** o texto abaixo; `{{1}}`, `{{2}}`... são preenchidos pelo sistema na ordem

Os textos vêm de `src/mensagens.ts`. Se mudar um texto lá, mude o modelo na Meta também (e espere aprovar de novo).

## `agenda_confirmacao`

Olá, {{1}}! Seu horário na {{2}} está confirmado: {{3}} em {{4}}. Se precisar cancelar, use o link {{5}} com até 2 horas de antecedência.

## `agenda_confirmacao_paga`

Olá, {{1}}! Recebemos seu pagamento de {{2}}. Seu horário na {{3}} está confirmado: {{4}} em {{5}}. Se precisar cancelar, use o link {{6}} com até 2 horas de antecedência.

## `agenda_lembrete_24h`

Lembrete: você tem {{1}} na {{2}} em {{3}}. Se não puder ir, cancele pelo link {{4}} para liberar o horário.

## `agenda_lembrete_2h`

Lembrete: daqui a pouco, {{1}}, você tem {{2}} na {{3}}. Se não puder ir, cancele pelo link {{4}} para liberar o horário.

## `agenda_cancelado_cliente`

Cancelado: seu horário de {{1}} na {{2}} em {{3}} foi cancelado.

## `agenda_cancelado_cliente_devolvido`

Cancelado. Devolvemos {{1}} no seu Pix. Seu horário de {{2}} na {{3}} em {{4}} foi cancelado.

## `agenda_cancelado_cliente_devolucao_pendente`

Cancelado: seu horário de {{1}} na {{2}} em {{3}} foi cancelado. A devolução de {{4}} será feita pelo estabelecimento.

## `agenda_cancelado_dono`

Seu horário foi cancelado pelo estabelecimento: {{1}} na {{2}} em {{3}}. Para remarcar, fale com {{4}} pelo WhatsApp.

## `agenda_cancelado_dono_devolvido`

Seu horário foi cancelado pelo estabelecimento: {{1}} na {{2}} em {{3}}. Devolvemos {{4}} no seu Pix. Para remarcar, fale com {{5}} pelo WhatsApp.

## `agenda_cancelado_dono_devolucao_pendente`

Seu horário foi cancelado pelo estabelecimento: {{1}} na {{2}} em {{3}}. A devolução de {{4}} será feita pelo estabelecimento. Para remarcar, fale com {{5}} pelo WhatsApp.

## `agenda_pagamento_atrasado`

Recebemos seu Pix depois do prazo e o horário na {{1}} já tinha sido liberado. Devolvemos {{2}} no seu Pix.

## `agenda_pagamento_atrasado_pendente`

Recebemos seu Pix depois do prazo e o horário na {{1}} já tinha sido liberado. A devolução de {{2}} será feita pelo estabelecimento.

## `agenda_pagamento_apos_cancelar`

Recebemos seu Pix, mas essa reserva na {{1}} já tinha sido cancelada. Devolvemos {{2}} no seu Pix.

## `agenda_pagamento_apos_cancelar_pendente`

Recebemos seu Pix, mas essa reserva na {{1}} já tinha sido cancelada. A devolução de {{2}} será feita pelo estabelecimento.

## `agenda_barbeiro_novo`

Novo agendamento: {{1}}, {{2}}, {{3}}. Confira na sua agenda.

## `agenda_barbeiro_novo_pago`

Novo agendamento: {{1}}, {{2}}, {{3}}, pago {{4}}. Confira na sua agenda.

## `agenda_barbeiro_cancelado`

Cancelado: {{1}}, {{2}}, {{3}}. O horário ficou livre na sua agenda.

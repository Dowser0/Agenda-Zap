# Casos — Agendamento por WhatsApp (versão 1)

Escopo da versão 1 (escolhas feitas, podem mudar):

- Um negócio com **um profissional** e uma agenda. Vários profissionais fica para depois.
- O dono cadastra serviços (nome e duração) e horário de funcionamento.
- O cliente agenda por um **link público**, informando nome e número de WhatsApp. Não precisa criar conta.
- Lembrete automático por WhatsApp **24 horas** e **2 horas** antes. Cada mensagem traz um link para cancelar.
- Fuso horário do negócio: `America/Sao_Paulo` por padrão.
- Sem pagamento online na versão 1.
- Nos testes, o envio de WhatsApp usa um "carteiro falso" que só registra as mensagens. A ligação com o WhatsApp de verdade (API oficial da Meta) vem num passo separado.

---

## Configuração do negócio

## C01 — Cadastrar serviço

- Dado: um negócio sem serviços
- Quando: o dono cadastra "Corte" com 30 minutos
- Espero: a lista de serviços mostra "Corte — 30 min"
- Tipo: normal

## C02 — Duração inválida

- Dado: o formulário de serviço
- Quando: o dono informa duração 0, negativa, decimal (12,5) ou acima de 480 minutos
- Espero: o serviço não é salvo e aparece "Duração deve ser um número inteiro entre 5 e 480 minutos"
- Tipo: erro

## C03 — Nome de serviço com acento e emoji

- Dado: o formulário de serviço
- Quando: o dono cadastra "Barba & Bigode ✂️"
- Espero: o nome é salvo e exibido exatamente assim
- Tipo: extremo

## C04 — Nome de serviço vazio ou enorme

- Dado: o formulário de serviço
- Quando: o nome é vazio, só espaços, ou tem mais de 60 caracteres
- Espero: não salva e mostra "Nome deve ter entre 1 e 60 caracteres"
- Tipo: erro

## C05 — Horário de funcionamento

- Dado: um negócio
- Quando: o dono define seg a sex 09:00–18:00, sábado 09:00–13:00, domingo fechado
- Espero: o link mostra horários só dentro desses intervalos, e domingo aparece como fechado
- Tipo: normal

## C06 — Horário de funcionamento invertido

- Dado: o formulário de horário
- Quando: o dono informa abertura 18:00 e fechamento 09:00
- Espero: não salva e mostra "O fechamento deve ser depois da abertura"
- Tipo: erro

## C07 — Bloquear um dia (folga ou feriado)

- Dado: 25/12 é sexta-feira, dia normal de trabalho
- Quando: o dono bloqueia 25/12
- Espero: o link não oferece nenhum horário em 25/12
- Tipo: normal

---

## Horários disponíveis no link

## C08 — Gerar horários livres

- Dado: seg 09:00–12:00, serviço de 30 min, nenhum agendamento
- Quando: o cliente abre o link e escolhe essa segunda
- Espero: aparecem 09:00, 09:30, 10:00, 10:30, 11:00, 11:30 (6 horários)
- Tipo: normal

## C09 — Serviço não cabe no fim do expediente

- Dado: seg 09:00–10:00, serviço de 45 min
- Quando: o cliente vê a segunda
- Espero: aparece só 09:00 (09:30 não aparece, pois terminaria 10:15)
- Tipo: extremo

## C10 — Horário ocupado some

- Dado: existe agendamento seg 10:00–10:30
- Quando: o cliente vê a segunda para um serviço de 30 min
- Espero: 10:00 não aparece; 09:30 e 10:30 aparecem
- Tipo: normal

## C11 — Serviço longo não pode sobrepor agendamento

- Dado: existe agendamento seg 10:00–10:30
- Quando: o cliente vê a segunda para um serviço de 60 min
- Espero: 09:30 não aparece (iria até 10:30, sobrepondo); 09:00 aparece
- Tipo: extremo

## C12 — Não oferece horário no passado

- Dado: agora é seg 10:10
- Quando: o cliente vê os horários de hoje
- Espero: só aparecem horários a partir de 11:00 (antecedência mínima de 30 min arredondada para o próximo horário)
- Tipo: extremo

## C13 — Limite de dias à frente

- Dado: limite de 30 dias para agendar
- Quando: o cliente tenta ver uma data 31 dias à frente
- Espero: a data aparece desabilitada e não mostra horários
- Tipo: extremo

## C14 — Virada de mês e de ano

- Dado: hoje é 31/12, negócio aberto em 01/01
- Quando: o cliente navega para o dia seguinte
- Espero: mostra 01/01 do ano seguinte com os horários corretos
- Tipo: extremo

## C15 — Dia lotado

- Dado: todos os horários de sábado estão ocupados
- Quando: o cliente vê sábado
- Espero: aparece "Sem horários livres neste dia" e nenhum horário
- Tipo: extremo

---

## Agendar

## C16 — Agendar com sucesso

- Dado: seg 10:00 livre
- Quando: o cliente escolhe "Corte" seg 10:00, nome "João" e WhatsApp (11) 91234-5678
- Espero: o agendamento é criado, o cliente vê a confirmação com data, hora e serviço, e recebe uma mensagem de confirmação no WhatsApp +5511912345678
- Tipo: normal

## C17 — Normalizar número de WhatsApp

- Dado: o formulário de agendamento
- Quando: o cliente digita "11 91234-5678", "(11)912345678", "+55 11 91234 5678" ou "5511912345678"
- Espero: todos viram +5511912345678
- Tipo: extremo

## C18 — Número de WhatsApp inválido

- Dado: o formulário de agendamento
- Quando: o número tem letras, tem poucos dígitos (ex.: 1234) ou DDD inexistente (ex.: 00)
- Espero: não agenda e mostra "Número de WhatsApp inválido"
- Tipo: erro

## C19 — Nome do cliente vazio, enorme ou com acento

- Dado: o formulário de agendamento
- Quando: o nome é vazio, só espaços, ou tem mais de 80 caracteres; e quando é "José Conceição 😀"
- Espero: vazio/enorme não agenda e mostra "Informe seu nome (até 80 caracteres)"; "José Conceição 😀" é aceito e aparece igual na agenda e na mensagem
- Tipo: extremo

## C20 — Dois clientes no mesmo horário ao mesmo tempo

- Dado: seg 10:00 livre
- Quando: dois clientes confirmam seg 10:00 praticamente juntos
- Espero: só um agendamento é criado; o outro vê "Esse horário acabou de ser ocupado, escolha outro"
- Tipo: extremo

## C21 — Horário que deixou de existir

- Dado: o cliente abriu o link e o dono bloqueou o dia logo depois
- Quando: o cliente confirma um horário daquele dia
- Espero: não agenda e mostra "Esse horário não está mais disponível"
- Tipo: erro

## C22 — Mesmo cliente, agendamentos repetidos

- Dado: o número +5511912345678 já tem 3 agendamentos futuros
- Quando: tenta um quarto
- Espero: não agenda e mostra "Você já tem 3 horários marcados. Cancele um para marcar outro"
- Tipo: extremo

---

## Lembretes por WhatsApp

## C23 — Lembrete 24 horas antes

- Dado: agendamento ter 15:00
- Quando: o relógio chega em seg 15:00
- Espero: sai uma mensagem para o cliente com nome do negócio, serviço, data, hora e link para cancelar
- Tipo: normal

## C24 — Lembrete 2 horas antes

- Dado: agendamento ter 15:00
- Quando: o relógio chega em ter 13:00
- Espero: sai a segunda mensagem de lembrete
- Tipo: normal

## C25 — Agendamento feito em cima da hora

- Dado: agora é ter 14:00
- Quando: o cliente agenda ter 15:00
- Espero: sai só a confirmação; nenhum lembrete de 24h nem de 2h (já passaram)
- Tipo: extremo

## C26 — Lembrete nunca sai duas vezes

- Dado: o lembrete de 24h já foi enviado
- Quando: o sistema roda a checagem de lembretes de novo (ou reinicia)
- Espero: nenhuma mensagem repetida
- Tipo: extremo

## C27 — Falha no envio do WhatsApp

- Dado: o serviço de WhatsApp está fora do ar
- Quando: chega a hora do lembrete
- Espero: tenta de novo até 3 vezes, com intervalo; se todas falharem, marca o lembrete como "falhou" e mostra isso ao dono no painel; o agendamento continua válido
- Tipo: erro

## C28 — Lembrete de agendamento cancelado

- Dado: o agendamento foi cancelado
- Quando: chega a hora em que sairia o lembrete
- Espero: nenhuma mensagem é enviada
- Tipo: extremo

## C29 — Horário de verão / fuso

- Dado: negócio em America/Sao_Paulo e agendamento às 09:00 hora local
- Quando: o servidor roda em UTC
- Espero: o lembrete de 2h sai às 07:00 hora local, e a mensagem mostra "09:00"
- Tipo: extremo

---

## Cancelar

## C30 — Cliente cancela pelo link

- Dado: agendamento futuro com link de cancelamento
- Quando: o cliente abre o link e confirma o cancelamento
- Espero: o agendamento fica "cancelado", o horário volta a aparecer livre no link e o cliente recebe uma mensagem "Cancelado"
- Tipo: normal

## C31 — Link de cancelamento adivinhado ou alterado

- Dado: um link de cancelamento com código trocado ou inventado
- Quando: alguém abre esse link
- Espero: mostra "Link inválido" e nada é cancelado
- Tipo: erro

## C32 — Cancelar em cima da hora ou depois

- Dado: faltam menos de 2 horas para o horário (ou o horário já passou)
- Quando: o cliente tenta cancelar pelo link
- Espero: não cancela e mostra "Para cancelar com menos de 2 horas, fale direto com o estabelecimento" com o número do negócio
- Tipo: extremo

## C33 — Cancelar duas vezes

- Dado: agendamento já cancelado
- Quando: o cliente abre o link de novo
- Espero: mostra "Este horário já foi cancelado" e não envia outra mensagem
- Tipo: extremo

## C34 — Dono cancela pelo painel

- Dado: agendamento futuro
- Quando: o dono cancela no painel
- Espero: o cliente recebe "Seu horário foi cancelado pelo estabelecimento" e o horário volta a ficar livre
- Tipo: normal

---

## Painel do dono e segurança

## C35 — Agenda do dia

- Dado: 3 agendamentos hoje e 1 cancelado
- Quando: o dono abre o painel
- Espero: vê os 3 ativos em ordem de horário e o cancelado separado
- Tipo: normal

## C36 — Painel exige login

- Dado: alguém sem login
- Quando: tenta abrir o painel ou a API do painel
- Espero: é mandado para a tela de login; nenhum dado de cliente aparece
- Tipo: erro

## C37 — Link público não vaza dados de clientes

- Dado: agendamentos existentes
- Quando: alguém abre o link público ou a API pública
- Espero: vê só horários livres; nunca nomes ou números de outros clientes
- Tipo: erro

## C38 — Agenda com muitos agendamentos

- Dado: 1.000 agendamentos no mês
- Quando: o cliente abre um dia no link
- Espero: os horários aparecem corretos (mesmo resultado dos casos acima)
- Tipo: extremo

---

## Casos acrescentados depois da revisão por segunda IA

## C39 — Nome com quebra de linha ou link

- Dado: o formulário de agendamento
- Quando: o nome tem quebra de linha, caractere de controle ou um link (ex.: "http://golpe.com", "www.golpe.com", "acesse golpe.com")
- Espero: não agenda e mostra "O nome não pode ter links nem quebras de linha" (evita usar o WhatsApp do negócio para mandar golpe a outras pessoas)
- Tipo: erro

## C40 — Tentativas de login limitadas

- Dado: alguém errou a senha do painel 5 vezes em 15 minutos, do mesmo endereço
- Quando: tenta de novo, mesmo com a senha certa
- Espero: recebe "Muitas tentativas. Tente de novo em 15 minutos" e não entra
- Tipo: erro

## C41 — Link de cancelamento abre uma página de confirmação

- Dado: o cliente recebeu o link de cancelamento no WhatsApp
- Quando: abre o link
- Espero: vê os dados do horário e um botão "Confirmar cancelamento"; só abrir o link não cancela nada (a pré-visualização do WhatsApp também abre links). Ao confirmar, cancela como no C30
- Tipo: normal

## C42 — Muitos agendamentos seguidos do mesmo endereço

- Dado: 10 agendamentos feitos na última hora a partir do mesmo endereço
- Quando: tenta o 11º
- Espero: não agenda e mostra "Muitos agendamentos seguidos. Tente mais tarde"
- Tipo: erro

## C43 — Lembrete de 24h atrasado não sai junto com o de 2h

- Dado: o sistema ficou fora do ar e voltou 1 hora antes do horário
- Quando: processa as mensagens
- Espero: o lembrete de 24h é descartado; sai só o de 2h
- Tipo: extremo

## C44 — Dono não cancela horário que já passou

- Dado: um agendamento cujo horário já passou
- Quando: o dono tenta cancelar
- Espero: mostra "Esse horário já passou" e não manda mensagem ao cliente
- Tipo: erro

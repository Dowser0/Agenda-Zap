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

---

## Telas do cliente

Visual: moderno e elegante, limpo, cantos arredondados, uma cor de destaque, pensado primeiro para o celular. Tudo servido pelo próprio servidor.

## C45 — Abrir o link do negócio

- Dado: o servidor rodando com a "Barbearia do Zé" e serviços cadastrados
- Quando: o cliente abre http://localhost:3000/
- Espero: vê o nome do negócio no topo e os serviços como cartões com nome e duração ("Corte · 30 min"); sem serviços, aparece "Nenhum serviço disponível no momento"
- Tipo: normal

## C46 — Escolher o dia

- Dado: um serviço escolhido
- Quando: a tela de dias aparece
- Espero: uma faixa com hoje e os próximos 30 dias (dia da semana e número); dias sem nenhum horário (fechado, bloqueado ou lotado) aparecem apagados e não dá para clicar
- Tipo: normal

## C47 — Escolher o horário

- Dado: um dia escolhido
- Quando: os horários aparecem
- Espero: botões em grade com os horários livres; o escolhido fica destacado; dá para trocar de dia ou de serviço sem recomeçar
- Tipo: normal

## C48 — Preencher os dados

- Dado: serviço, dia e horário escolhidos
- Quando: o cliente digita nome e WhatsApp
- Espero: o WhatsApp vai ganhando a máscara "(11) 91234-5678" enquanto digita; o botão "Confirmar agendamento" só fica ativo com nome e número completos; um resumo (serviço, dia, hora) fica visível
- Tipo: normal

## C49 — Agendamento confirmado

- Dado: dados preenchidos
- Quando: clica em "Confirmar agendamento"
- Espero: o botão mostra que está enviando e não aceita clique duplo; depois aparece uma tela de sucesso com o resumo, "Você vai receber a confirmação no WhatsApp" e o link para cancelar
- Tipo: normal

## C50 — Erro ao confirmar

- Dado: dados preenchidos
- Quando: o servidor recusa (horário ocupado, WhatsApp inválido, nome com link, limite de horários)
- Espero: a mensagem do servidor aparece em destaque junto do formulário e o que foi digitado continua lá; se o horário foi ocupado, a lista de horários é atualizada e o cliente escolhe outro
- Tipo: erro

## C51 — Página de cancelamento com o mesmo visual

- Dado: o link de cancelamento
- Quando: o cliente abre
- Espero: um cartão com negócio, serviço, data e hora e o botão "Confirmar cancelamento"; depois, a confirmação "Seu horário foi cancelado" com um link para marcar outro horário; link inválido, já cancelado e menos de 2h mostram a mensagem certa no mesmo visual
- Tipo: normal

## C52 — Celular primeiro

- Dado: tela de 360 px de largura
- Quando: o cliente usa qualquer passo
- Espero: nada corta nem rola para o lado; botões com pelo menos 44 px de altura; no computador, o conteúdo fica centralizado com largura confortável
- Tipo: extremo

## C53 — Acessível

- Dado: alguém usando só o teclado ou leitor de tela
- Quando: percorre os passos
- Espero: dá para fazer tudo com Tab e Enter; campos têm rótulo; erros são anunciados; o contraste do texto segue o nível AA
- Tipo: extremo

## C54 — Sem conexão

- Dado: o servidor fora do ar ou sem internet
- Quando: a página tenta buscar serviços, dias ou horários, ou confirmar
- Espero: aparece "Não foi possível conectar. Tente de novo." com um botão "Tentar de novo", sem perder o que foi escolhido
- Tipo: erro

## C55 — Nada de código injetado

- Dado: um serviço ou nome de negócio com caracteres como "<b>" ou "<script>"
- Quando: aparece na tela
- Espero: aparece como texto, nunca vira código na página
- Tipo: erro

## C56 — Voltar

- Dado: qualquer passo depois do primeiro
- Quando: o cliente toca em "Voltar"
- Espero: volta um passo mantendo o que já tinha escolhido
- Tipo: normal

## Casos acrescentados depois da segunda revisão

## C57 — Respostas fora de ordem

- Dado: o servidor está lento
- Quando: o cliente toca na segunda e, logo depois, na terça (ou troca de serviço)
- Espero: aparecem os horários da terça, nunca os da segunda, mesmo que a resposta da segunda chegue por último
- Tipo: extremo

## C58 — "Tentar de novo" tocado duas vezes

- Dado: a conexão caiu ao confirmar
- Quando: o cliente toca duas vezes em "Tentar de novo"
- Espero: o agendamento é enviado uma vez só e aparece a tela de sucesso
- Tipo: extremo

## C59 — Botão voltar do celular

- Dado: qualquer passo depois do primeiro
- Quando: o cliente usa o voltar do celular ou do navegador
- Espero: volta um passo dentro da página, como o botão "Voltar", sem sair do site
- Tipo: normal

## C60 — Foco do teclado no lugar certo

- Dado: alguém usando só o teclado
- Quando: escolhe um dia, ou os horários terminam de carregar
- Espero: o foco continua no dia escolhido (não volta para o título); ao mudar de passo, o foco vai para o título do passo novo
- Tipo: extremo

## C61 — Erro do servidor não parece lista vazia

- Dado: o servidor responde com erro (ex.: sobrecarregado)
- Quando: a página busca serviços, dias ou horários
- Espero: aparece a mensagem de erro com "Tentar de novo", e não "Nenhum serviço disponível"
- Tipo: erro

---

## Pagamento por Pix e WhatsApp de verdade

Escolhas aprovadas: pagamento do **valor total** por **Pix**, vaga reservada por **15 minutos** esperando o pagamento, devolução automática quando o cliente cancela com 2h ou mais.

## Preço

## C62 — Dono define o preço do serviço

- Dado: o painel do dono
- Quando: cadastra "Corte" por R$ 45,00
- Espero: o preço é salvo; preço 0, negativo, com mais de 2 casas decimais ou acima de R$ 10.000,00 é recusado com "Preço deve ser entre R$ 1,00 e R$ 10.000,00"
- Tipo: normal

## C63 — Cliente vê o preço

- Dado: serviços com preço
- Quando: o cliente abre o link
- Espero: os cartões mostram "Corte · 30 min · R$ 45,00" e o resumo antes de confirmar mostra o valor
- Tipo: normal

## Reserva e pagamento

## C64 — Confirmar gera o Pix e reserva a vaga

- Dado: dados preenchidos
- Quando: o cliente toca em "Ir para o pagamento"
- Espero: o horário fica "aguardando pagamento" e some para os outros clientes; aparecem o QR Code Pix, o código "copia e cola" com botão de copiar, o valor e o tempo restante (15:00)
- Tipo: normal

## C65 — Pix pago confirma a vaga

- Dado: um agendamento aguardando pagamento
- Quando: o serviço de Pix avisa que o pagamento foi recebido
- Espero: o agendamento vira "confirmado"; o cliente recebe a confirmação no WhatsApp; o barbeiro recebe "Novo agendamento: João, Corte, seg 21/12 às 10:00, pago R$ 45,00"
- Tipo: normal

## C66 — Prazo de pagamento acaba

- Dado: um agendamento aguardando pagamento há 15 minutos
- Quando: o prazo acaba
- Espero: a reserva é cancelada, o horário volta a ficar livre, a tela mostra "O prazo para pagar acabou" e nenhuma confirmação é enviada; se o Pix chegar depois, o valor é devolvido automaticamente
- Tipo: extremo

## C67 — Aviso de pagamento falso ou repetido

- Dado: o endereço que recebe os avisos do serviço de Pix
- Quando: chega um aviso sem o código secreto, ou o mesmo aviso duas vezes
- Espero: o falso é recusado e nada muda; o repetido confirma uma vez só, sem mensagens duplicadas
- Tipo: erro

## C68 — Valor pago diferente

- Dado: cobrança de R$ 45,00
- Quando: o aviso diz que foi pago outro valor
- Espero: não confirma automaticamente; aparece no painel para o dono resolver
- Tipo: erro

## C69 — Tela atualiza sozinha

- Dado: o cliente na tela do Pix
- Quando: o pagamento cai
- Espero: em poucos segundos a tela muda para "Pagamento recebido! Horário confirmado", sem recarregar
- Tipo: normal

## C70 — Serviço de Pix fora do ar

- Dado: o serviço de Pix não responde
- Quando: o cliente toca em "Ir para o pagamento"
- Espero: nada é reservado; aparece "Não foi possível gerar o Pix. Tente de novo." e os dados continuam preenchidos
- Tipo: erro

## C71 — Lembretes só para quem pagou

- Dado: um agendamento aguardando pagamento
- Quando: chega a hora de um lembrete
- Espero: nenhum lembrete sai; eles só valem para agendamentos confirmados
- Tipo: extremo

## C72 — Limite por número conta as reservas

- Dado: um número com 3 horários entre confirmados e aguardando pagamento
- Quando: tenta um quarto
- Espero: recusado como no C22
- Tipo: extremo

## Cancelamento com dinheiro de volta

## C73 — Cliente cancela com 2h ou mais

- Dado: um agendamento pago
- Quando: o cliente cancela pelo link com 2h ou mais de antecedência
- Espero: o Pix é devolvido automaticamente; o cliente recebe "Cancelado. Devolvemos R$ 45,00 no seu Pix"; o barbeiro recebe "Cancelado: João, Corte, seg 21/12 às 10:00"
- Tipo: normal

## C74 — Dono cancela

- Dado: um agendamento pago
- Quando: o dono cancela
- Espero: devolve sempre o valor inteiro e avisa o cliente
- Tipo: normal

## C75 — Devolução falha

- Dado: o serviço de Pix recusa a devolução
- Quando: um cancelamento tenta devolver
- Espero: o agendamento fica cancelado mesmo assim, e a devolução aparece no painel como "pendente" para o dono resolver
- Tipo: erro

## WhatsApp de verdade

## C76 — Número do barbeiro

- Dado: o número do barbeiro configurado
- Quando: um agendamento é confirmado ou cancelado
- Espero: o barbeiro recebe a mensagem; sem número configurado, só o cliente recebe e o painel avisa "Cadastre o WhatsApp do barbeiro"
- Tipo: normal

## C77 — Mensagens aprovadas pela Meta

- Dado: o WhatsApp oficial configurado
- Quando: o sistema manda confirmação, lembrete ou cancelamento
- Espero: usa o modelo de mensagem aprovado de cada tipo, com nome, serviço, data, hora e link; se a Meta recusar, a falha aparece no painel e é tentada de novo como no C27
- Tipo: normal

## C78 — Modo de teste sem contas

- Dado: nenhuma chave configurada
- Quando: alguém usa o sistema no computador
- Espero: tudo funciona com Pix simulado (um botão "Simular pagamento" só aparece nesse modo) e mensagens só no log
- Tipo: normal

## C79 — Chaves protegidas

- Dado: chaves do WhatsApp e do Pix configuradas
- Quando: o sistema roda ou registra erros
- Espero: as chaves nunca aparecem no código, no GitHub, nas páginas nem nos logs
- Tipo: erro

## C80 — Modelos que a Meta aceita (veio da implementação)

- Dado: os modelos de mensagem do sistema
- Quando: são enviados para a Meta aprovar
- Espero: nenhum começa nem termina com um valor variável, os números {{1}}, {{2}}... não pulam, e cada um tem até 1024 caracteres (a Meta recusa modelos assim)
- Tipo: limite

## Casos que vieram da revisão do pagamento

## C81 — Devolução interrompida não some

- Dado: um agendamento pago sendo cancelado
- Quando: o programa para (ou o Asaas demora) no meio da devolução
- Espero: a devolução já aparece como pendente no painel, com o aviso de conferir no Asaas antes de devolver à mão
- Tipo: erro

## C82 — Aviso de pagamento com valor zero

- Dado: uma reserva aguardando Pix
- Quando: chega um aviso de pagamento com valor zero
- Espero: o aviso é ignorado
- Tipo: limite

## C83 — Prazo acabou: Pix sai do ar

- Dado: uma reserva cujo prazo de 15 minutos acabou
- Quando: o sistema faz a rotina de mensagens, ou o cliente abre o link
- Espero: a cobrança é cancelada no Asaas (ninguém consegue pagar depois) e o link mostra a reserva como encerrada
- Tipo: limite

## C84 — Desistir antes de pagar

- Dado: uma reserva ainda não paga, a menos de 2 horas do horário
- Quando: o cliente cancela pelo link
- Espero: a vaga é liberada na hora, o Pix sai do ar e nenhuma mensagem é enviada
- Tipo: normal

## C85 — Pix que chega tarde explica o motivo

- Dado: uma reserva que expirou ou foi cancelada
- Quando: o Pix chega mesmo assim
- Espero: o valor é devolvido e o cliente recebe uma mensagem dizendo o motivo certo (prazo acabou ou reserva cancelada); se a devolução falhar, ele é avisado de que o estabelecimento vai devolver
- Tipo: erro

## C86 — Atualizar sem perder lembretes

- Dado: um banco da versão anterior com lembretes já programados
- Quando: o sistema novo é instalado por cima
- Espero: os lembretes saem com os valores certos no modelo da Meta
- Tipo: limite

Também da revisão: o servidor não sobe com `MODO_TESTE=sim` junto com a chave do Asaas, `ASAAS_URL` é obrigatória com a chave, e o botão "Simular pagamento" não cria uma segunda consulta repetida.

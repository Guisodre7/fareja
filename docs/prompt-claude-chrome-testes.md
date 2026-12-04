# Prompt para o Claude in Chrome — testes manuais do Raero (03/12/2026)

Cole no Claude in Chrome, com o Gmail, a Brevo e o app do Raero (app.raero.com.br, já logado) abertos. Alguns passos precisam de você olhar o celular ou a tela do computador: o Claude avisa quando.

```
Você vai testar o app Raero (raero.com.br) no meu navegador e me entregar um relatório. Sou o dono e autorizo só o que está abaixo. Uma etapa por vez, em abas novas. Não compre nada, não preencha dados de cartão, não mude configurações além das descritas. Se algo pedir pagamento, login que não esteja aberto ou qualquer coisa fora do roteiro, PARE e me pergunte. No fim, um relatório com OK / FALHOU por etapa e um print de cada tela importante.

ETAPA 1 — Busca preenchida nos sites das companhias
Abra cada link e diga, para cada um, se caiu NA LISTA DE VOOS de Salvador → São Paulo (Congonhas) em 20/12/2026, 1 adulto (e não na página inicial, num formulário vazio ou num erro). Espere a página carregar por completo (até 20 s).
- Azul: https://www.voeazul.com.br/br/pt/home/selecao-voo?c[0].ds=SSA&c[0].std=12/20/2026&c[0].as=CGH&p[0].t=ADT&p[0].c=1&p[0].cp=false&f.dl=3&f.dr=3&cc=BRL
- GOL: https://b2c.voegol.com.br/compra/busca-parceiros?pv=br&tipo=DF&de=SSA&para=CGH&ida=20-12-2026&ADT=1&CHD=0&INF=0
- LATAM: https://www.latamairlines.com/br/pt/oferta-voos?origin=SSA&outbound=2026-12-20T12:00:00.000Z&destination=CGH&inbound=null&adt=1&chd=0&inf=0&trip=OW&cabin=Economy&redemption=false&sort=RECOMMENDED
Resultado esperado no relatório: "Azul: lista certa / página inicial / erro", idem GOL e LATAM.

ETAPA 2 — Link de compra do Raero
1. Em app.raero.com.br, abra uma viagem que tenha preço e clique no botão principal de compra.
2. Diga em que site caiu, se a página mostra o voo daquela rota e data com o botão de comprar, e se os preços estão em R$ ou em dólar. Não clique em comprar.
3. Se estiver em dólar, troque a moeda no próprio site (canto superior → Currency → BRL), recarregue e diga se ficou em R$.

ETAPA 3 — E-mails fora da aba Promoções
1. Na Brevo (app.brevo.com): procure em Transacional → Configurações, ou Settings → Tracking, uma opção para desligar o rastreamento de ABERTURA e de CLIQUE dos e-mails transacionais. Se existir, desligue e me diga onde estava.
2. Se não existir, abra o suporte/chat da Brevo e envie exatamente: "Please disable open and click tracking for transactional emails sent from avisos@raero.com.br. Account owner request." Me diga o número do chamado.
3. Em admin.raero.com.br → Convites → "Enviar e-mails de teste para mim". Espere 2 minutos e, no Gmail, diga em qual aba cada um dos 5 e-mails caiu (Principal ou Promoções), e confira que vêm SEM imagem, com o nome "Raero" em texto, um único botão verde e o rodapé em texto.

ETAPA 4 — Notificação neste computador
1. Em app.raero.com.br/conta, clique em "Ativar avisos neste computador" e permita.
2. Clique em "Enviar um teste".
3. PARE e me pergunte: "A notificação apareceu na tela do computador?" (você não consegue ver a notificação do sistema; eu respondo).
4. Se eu disser que não, siga o passo que a própria tela mostra e repita uma vez.

ETAPA 5 — Viagem internacional
1. Em app.raero.com.br, clique em "+ Acompanhar uma viagem" e crie: São Paulo → Lisboa, em março de 2027, 1 adulto, sem preço máximo.
2. Diga se as 4 etapas funcionaram e se a viagem aparece em "Suas viagens". (O preço pode levar até 1 hora; eu confiro depois.)

ETAPA 6 — Aviso de preço por e-mail
1. No Gmail, procure o e-mail "Mudamos a política de privacidade do Raero" (enviado em 03/12). Diga se chegou, em qual aba (Principal ou Promoções) e se o botão "Abrir Sua conta" leva a app.raero.com.br/conta.
2. Em app.raero.com.br/conta, abra "Sua conta" e marque "Receber também por e-mail os avisos de queda de preço". Diga se apareceu "Pronto: os avisos também chegam por e-mail."
3. Desmarque e diga se apareceu "Pronto: sem avisos por e-mail." Depois MARQUE DE NOVO (deixe ligado).
4. Não tente provocar um aviso de preço: ele só sai quando o preço cai de verdade.

ETAPA 7 — Aparência (tema claro padrão)
1. Em app.raero.com.br/conta, confira que a tela está CLARA (fundo claro), mesmo que o computador esteja no modo escuro.
2. Em "Sua conta" → Aparência, escolha "Escura". A tela deve ficar escura na hora. Recarregue: deve continuar escura.
3. Escolha "Clara (padrão)" de novo e recarregue: deve voltar a clara. Print das duas.

ETAPA 8 — O bilhete e a criação em etapas
1. Em "Suas viagens", confira em cada viagem: a cidade escrita grande e o código do aeroporto pequeno embaixo (ex.: "Salvador" e "SSA · …"), quem vai, a linha picotada, o preço por pessoa e o carimbo ("Vigiando" ou "↓ X% desde o início").
2. Clique em "+ Acompanhar uma viagem" e NÃO salve: escolha Recife → Brasília e confira que o bilhete do topo mostra "Recife" e "Brasília". Clique em Continuar; escolha um mês e confira que o bilhete mostra o mês; Continuar; aumente Adultos para 2 e confira "2 adultos"; Continuar. Na etapa 4, clique em Voltar até a etapa 1 e saia pelo link "← Suas viagens" (sem criar a viagem).
3. Diga se algo ficou cortado, sobreposto ou difícil de ler.

ETAPA 9 — Conferência das correções de 04/12
1. Companhia brasileira no botão principal: em app.raero.com.br, clique em "+ Acompanhar uma viagem" e crie Salvador (SSA) → São Paulo (Congonhas, CGH), em dezembro de 2026, 1 adulto. Em até 1 hora, quando aparecer o preço: se o menor for da GOL ou da LATAM, o botão principal deve ser "Comprar no site da GOL" (ou LATAM) e abrir a LISTA DE VOOS dessa rota e data no site da companhia. Se for da Azul, o botão principal é o da Aviasales e "Prefiro o site da Azul" fica embaixo. Diga o que aconteceu (se ainda não houver preço, anote e confira depois). Não compre.
2. Aviasales: o botão agora diz "Ver os voos de <data> na Aviasales". Confira que abre a busca daquela data (é o esperado; ele não promete mais um voo específico).
3. E-mails: em admin.raero.com.br → Convites → "Enviar e-mails de teste para mim". Diga em qual aba do Gmail caíram "Seu acesso ao Raero está pronto" e o de acompanhar viagem junto (antes iam para Promoções).
4. Notificações presas: em app.raero.com.br/conta, clique em "Ativar avisos neste computador" e NÃO responda ao pedido do navegador. Em até 30 segundos o botão deve voltar como "Tentar de novo" com uma explicação. Depois permita e clique em "Tentar de novo".
5. Etapas: em "+ Acompanhar uma viagem", confira que nas etapas 2 (meses e "Só alguns dias do mês") e 3 ("Bebês no colo") nada fica coberto pelos botões. Escolha um mês na etapa 2, volte até a etapa 1 e confira que o bilhete do topo continua mostrando o mês (não "Quando?"). Saia sem salvar.

FIM: relatório com OK / FALHOU por etapa, o que viu e os prints.
```

Quando o Claude in Chrome terminar, cole o relatório no chat da sessão principal ("Radar Aéreo: monitor de passagens"). Os resultados viram ajustes no código.

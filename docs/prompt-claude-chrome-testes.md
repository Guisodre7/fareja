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
3. Em admin.raero.com.br → Convites → "Enviar e-mails de teste para mim". Espere 2 minutos e, no Gmail, diga em qual aba cada um dos 5 e-mails caiu (Principal ou Promoções), e se aparecem com o logo, o botão e o rodapé.

ETAPA 4 — Notificação neste computador
1. Em app.raero.com.br/conta, clique em "Ativar avisos neste computador" e permita.
2. Clique em "Enviar um teste".
3. PARE e me pergunte: "A notificação apareceu na tela do computador?" (você não consegue ver a notificação do sistema; eu respondo).
4. Se eu disser que não, siga o passo que a própria tela mostra e repita uma vez.

ETAPA 5 — Viagem internacional
1. Em app.raero.com.br, clique em "Acompanhar outra viagem" e crie: São Paulo → Lisboa, em março de 2027, 1 adulto, sem preço máximo.
2. Diga se as 4 etapas funcionaram e se a viagem aparece em "Suas viagens". (O preço pode levar até 1 hora; eu confiro depois.)

FIM: relatório com OK / FALHOU por etapa, o que viu e os prints.
```

Quando o Claude in Chrome terminar, cole o relatório no chat da sessão principal ("Radar Aéreo: monitor de passagens"). Os resultados viram ajustes no código.

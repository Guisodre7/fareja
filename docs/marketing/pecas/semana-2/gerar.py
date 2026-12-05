# Gera os HTML das peças da semana 2 (posts 4 a 9). PNG: renderizar com Playwright 1080x1350.
import re
logo=re.sub(r'<\?xml[^>]*>','',open('../../../marca/raero-logo.svg').read()).strip()
white=logo.replace('#176B57','#FFFFFF').replace('#145C3D','#FFFFFF').replace('#172722','#FFFFFF')
def sized(svg,h): return svg.replace('<svg ',f'<svg style="height:{h}px;width:auto;display:block" ',1)
icon=open('../../../marca/raero-icon.svg').read().replace('<svg ','<svg style="width:56px;height:56px;display:block" ',1)
F='../../../../public/fonts/nunito-sans-latin-'
css=''.join(f"@font-face{{font-family:'NS';font-weight:{w};src:url('{F}{w}-normal.woff2')}}" for w in (400,600,700,800))+'''
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1350px}
body{font-family:'NS',sans-serif;color:#172722;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}
.pg{width:1080px;height:1350px;padding:88px 88px 72px;display:flex;flex-direction:column}
.foot{margin-top:auto;display:flex;justify-content:space-between;align-items:center;font-size:30px;font-weight:600}
.kick{font-size:30px;font-weight:700;text-transform:uppercase;letter-spacing:2px}
.tag{display:inline-block;font-size:26px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;padding:10px 20px;border-radius:999px;background:#FFF1CC;color:#805400}
'''
def page(name,body,bg):
    open(name,'w').write(f'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>{name}</title><style>{css}</style></head><body style="background:{bg}">{body}</body></html>')
foot_light=f'<div class="foot"><div>{sized(logo,48)}</div><span style="font-weight:800;color:#176B57">raero.com.br</span></div>'
foot_green=f'<div class="foot" style="color:#E3F3EA"><div>{sized(white,48)}</div><span style="font-weight:800;color:#fff">raero.com.br</span></div>'

# 4 — o que faz / o que não faz
faz=['Olha o preço da sua viagem várias vezes por dia','Avisa no celular ou no e-mail quando cai','Mostra de onde veio o preço e a hora','Leva você ao site da companhia aérea ou da agência']
nao=['Não vende passagem','Não pede cartão','Não cobra nada de você']
li=lambda t,s,c: f'<li style="display:flex;gap:22px;align-items:baseline;margin-top:18px;font-size:34px;line-height:1.28"><span style="flex:none;font-weight:800;color:{c}" aria-hidden="true">{s}</span><span>{t}</span></li>'
page('post-04-o-que-faz.html',f'''<div class="pg" style="background:#F7F8F6">
<p class="kick" style="color:#176B57">Para ficar claro</p>
<h1 style="margin-top:22px;font-size:76px;line-height:1.06;font-weight:800;letter-spacing:-1px">O Raero não vende passagem.</h1>
<div style="margin-top:40px;background:#fff;border-radius:28px;padding:36px 44px">
<p style="font-size:30px;font-weight:800;color:#145C3D">O QUE O RAERO FAZ</p><ul style="list-style:none">{''.join(li(t,'✓','#145C3D') for t in faz)}</ul></div>
<div style="margin-top:28px;background:#E8EEEA;border-radius:28px;padding:36px 44px">
<p style="font-size:30px;font-weight:800;color:#52635C">O QUE ELE NÃO FAZ</p><ul style="list-style:none">{''.join(li(t,'✗','#52635C') for t in nao)}</ul></div>
<p style="margin-top:28px;font-size:28px;line-height:1.4;color:#52635C">Grátis: o Raero ganha comissão quando você compra pelo link, e o preço para você é o mesmo.</p>
{foot_light}</div>''','#F7F8F6')

# 5 — aviso (exemplo)
page('post-05-a-gente-avisa.html',f'''<div class="pg" style="background:#176B57;color:#fff">
<h1 style="font-size:96px;line-height:1.04;font-weight:800;letter-spacing:-1.5px">A gente avisa<br><span style="color:#9BE3B6">quando cai.</span></h1>
<p style="margin-top:28px;font-size:38px;line-height:1.35;color:#E3F3EA;max-width:860px">Você não precisa abrir site nenhum. O aviso chega assim:</p>
<div style="margin-top:56px;background:#fff;color:#172722;border-radius:36px;padding:36px 40px;box-shadow:0 18px 40px rgba(0,0,0,.18)">
<div style="display:flex;align-items:center;gap:18px">{icon}<span style="font-size:28px;font-weight:700">Raero</span><span style="font-size:26px;color:#52635C">· agora</span></div>
<p style="margin-top:22px;font-size:40px;font-weight:800;line-height:1.2">Salvador → São Paulo, 10/jul: R$ 512</p>
<p style="margin-top:12px;font-size:32px;line-height:1.4;color:#172722">R$ 2.048 para 4 pessoas (estimativa). Caiu 11% desde que você começou a acompanhar. Preço indicativo: confira no site antes de pagar.</p>
</div>
<p style="margin-top:28px"><span class="tag">Exemplo ilustrativo · valores fictícios</span></p>
<p style="margin-top:24px;font-size:30px;line-height:1.4;color:#E3F3EA">O aviso vem quando o preço cai pelo menos 5% ou fica abaixo do limite que você escolher.</p>
{foot_green}</div>''','#176B57')

# 6 — família de 4 (conta de exemplo)
page('post-06-familia-de-4.html',f'''<div class="pg" style="background:#FFFFFF">
<p class="kick" style="color:#176B57">Viagem em família</p>
<h1 style="margin-top:22px;font-size:84px;line-height:1.06;font-weight:800;letter-spacing:-1px">Olhe o total,<br>não só o preço<br>por pessoa.</h1>
<div style="margin-top:60px;display:flex;align-items:center;gap:28px">
<div style="flex:1;background:#E8EEEA;border-radius:28px;padding:36px 32px"><p style="font-size:30px;color:#52635C;font-weight:600">por pessoa</p><p style="margin-top:6px;font-size:76px;font-weight:800">+R$ 100</p></div>
<p style="font-size:56px;font-weight:800;color:#52635C">× 4</p>
<div style="flex:1;background:#E3F3EA;border-radius:28px;padding:36px 32px;color:#145C3D"><p style="font-size:30px;font-weight:600">para a família</p><p style="margin-top:6px;font-size:76px;font-weight:800">+R$ 400</p></div>
</div>
<p style="margin-top:22px;font-size:26px;color:#52635C">Conta de exemplo.</p>
<p style="margin-top:44px;font-size:40px;line-height:1.35;font-weight:600">No Raero, você diz quantas pessoas vão. O aviso mostra o preço por pessoa e o total da família.</p>
{foot_light}</div>''','#FFFFFF')

# 7 — dado real: de madrugada
rows=[('29/11','20h25','R$ 745',''),('02/12','3h25','R$ 509','▼ caiu'),('04/12','21h20','R$ 1.035','▲ subiu')]
tr=''.join(f'''<div style="display:flex;align-items:baseline;padding:24px 0;border-top:{'0' if i==0 else '2px solid #DCE4DF'}">
<span style="font-size:38px;font-weight:700;width:150px">{d}</span><span style="font-size:30px;color:#52635C;width:150px">{h}</span>
<span style="font-size:30px;font-weight:700;flex:1;color:{'#145C3D' if 'caiu' in t else '#A52828' if 'subiu' in t else '#52635C'}">{t}</span>
<span style="font-size:52px;font-weight:800">{p}</span></div>''' for i,(d,h,p,t) in enumerate(rows))
page('post-07-de-madrugada.html',f'''<div class="pg" style="background:#F7F8F6">
<p class="kick" style="color:#176B57">Medido pelo Raero</p>
<h1 style="margin-top:22px;font-size:66px;line-height:1.1;font-weight:800">O Raero viu o preço<br>cair às 3h25 da madrugada.</h1>
<p style="margin-top:20px;font-size:38px;line-height:1.3;font-weight:600;color:#52635C">São Paulo → João Pessoa, ida em 11/01/2027, menor preço por pessoa:</p>
<div style="margin-top:36px;background:#fff;border-radius:28px;padding:12px 44px">{tr}</div>
<p style="margin-top:36px;font-size:44px;line-height:1.25;font-weight:800">Ninguém fica olhando o site a essa hora. <span style="color:#176B57">O Raero olha.</span></p>
<p style="margin-top:26px;font-size:24px;line-height:1.4;color:#52635C">Só ida, visto pelo Raero em dados de buscas recentes de passagens (Travelpayouts), horário de Brasília. São Paulo: todos os aeroportos. É registro, não oferta: preço muda.</p>
{foot_light}</div>''','#F7F8F6')

# 8 — prova do preço (exemplo)
page('post-08-prova-do-preco.html',f'''<div class="pg" style="background:#FFFFFF">
<p class="kick" style="color:#176B57">Sem achismo</p>
<h1 style="margin-top:22px;font-size:80px;line-height:1.06;font-weight:800;letter-spacing:-1px">Todo aviso mostra<br>de onde veio o preço.</h1>
<div style="margin-top:52px;border:3px solid #DCE4DF;border-radius:32px;padding:40px 44px;background:#F7F8F6">
<p style="font-size:36px;font-weight:800">Salvador → São Paulo, 10/jul</p>
<p style="margin-top:10px;font-size:64px;font-weight:800">R$ 512 <span style="font-size:32px;font-weight:600;color:#52635C">por pessoa</span></p>
<div style="margin-top:26px;font-size:32px;line-height:1.6">
<p><span style="color:#52635C">Fonte:</span> <b>site de busca de passagens</b></p>
<p><span style="color:#52635C">Visto em:</span> <b>04/07, 14h05</b></p>
<p><span style="color:#52635C">Link:</span> <b>a mesma busca, para você conferir</b></p></div>
<p style="margin-top:22px;font-size:28px;color:#52635C">Pode mudar: confira no site antes de pagar.</p>
</div>
<p style="margin-top:28px"><span class="tag">Exemplo ilustrativo · valores fictícios</span></p>
<p style="margin-top:28px;font-size:36px;line-height:1.38;font-weight:600">O Raero guarda fonte, valor, hora e link de cada aviso. Você vê o que a gente viu.</p>
{foot_light}</div>''','#FFFFFF')

# 9 — comece de graça, por convite
page('post-09-comece-de-graca.html',f'''<div class="pg" style="background:#176B57;color:#fff">
<div>{sized(white,66)}</div>
<h1 style="margin-top:130px;font-size:112px;line-height:1.04;font-weight:800;letter-spacing:-1.5px">Entre na lista.<br><span style="color:#9BE3B6">É de graça.</span></h1>
<p style="margin-top:48px;font-size:44px;line-height:1.35;font-weight:600;color:#fff;max-width:880px">O Raero está abrindo aos poucos, por convite.</p>
<p style="margin-top:22px;font-size:38px;line-height:1.38;color:#E3F3EA;max-width:880px">Entre na lista em raero.com.br e a gente avisa quando chegar a sua vez.</p>
<p style="margin-top:48px;font-size:28px;line-height:1.4;color:#E3F3EA;max-width:880px">Grátis: o Raero ganha comissão quando você compra pelo link. O preço para você é o mesmo.</p>
<div class="foot" style="color:#E3F3EA"><span>O radar das passagens</span><span style="font-weight:800;color:#fff">raero.com.br</span></div>
</div>''','#176B57')

import sys
# Símbolo Raero: R (haste + bojo + perna) com um arco de radar concêntrico ao bojo e o "ponto raro" depois da perna.
def symbol(stroke='#176B57', dot='#145C3D', sw=7.5):
    cx, cy, r, R = 26, 26, 10.5, 23
    return f'''<g fill="none" stroke="{stroke}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round">
  <path d="M14 56 V15.5 H{cx} A{r} {r} 0 0 1 {cx} 36.5 H14"/>
  <path d="M27 37 L39.5 54.5"/>
  <path d="M{cx} {cy-R} A{R} {R} 0 0 1 {cx+R} {cy}"/>
</g>
<circle cx="50.5" cy="55" r="4.8" fill="{dot}"/>'''
def svg(body, bg=None, vb='-2 -2 64 64', size=512):
    b = f'<rect x="-2" y="-2" width="64" height="64" fill="{bg}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" width="{size}" height="{size}">{b}{symbol(**body)}</svg>'
open('sym-light.svg','w').write(svg({}))
open('sym-dark.svg','w').write(svg({'stroke':'#48B99A','dot':'#9BE3B6'}, bg='#101A17'))
open('sym-mono.svg','w').write(svg({'stroke':'#172722','dot':'#172722'}))

from sym import symbol
w, upm, cap = map(float, open('word.txt').readline().split()); d = open('word.txt').read().split('\n',1)[1]
s = 44/cap; base = 59.75; wx = 70
def word(color): return f'<path transform="translate({wx} {base}) scale({s:.5f})" fill="{color}" d="{d}"/>'
W = wx + w*s + 2
def lockup(stroke, dot, text, bg=None):
    b = f'<rect x="-2" y="-2" width="{W+4:.1f}" height="66" fill="{bg}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 {W+4:.1f} 66">{b}{symbol(stroke,dot)}{word(text)}</svg>'
open('raero-logo.svg','w').write(lockup('#176B57','#145C3D','#172722'))
open('raero-logo-dark.svg','w').write(lockup('#48B99A','#9BE3B6','#F1F5F2'))
open('raero-logo-mono.svg','w').write(lockup('#172722','#172722','#172722'))
open('raero-symbol.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 64 64">{symbol()}</svg>')
icon = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#176B57"/>
<g transform="translate(19 18) scale(1)">{symbol('#FFFFFF','#FFFFFF')}</g></svg>'''
open('raero-icon.svg','w').write(icon)

"""Static token audit for design mockups (`design/*.dc.html`).

Checks against docs/plan/01-design-system.md:
- every element that holds visible text has a data-token role (its own or inherited)
- font-size matches that role at the mockup's width (mobile if the file name contains "Mobile")
- spacing (padding / margin / gap) is on the spacing scale
- colours are tokens; radius is 12, 16 or 999
- font family and weight match the role (bold/strong emphasis allowed inside text roles)
- line height matches the role (set inline on the role element); every role used also has a helmet rule
- interactive elements (a, button, input) that are not inline-in-sentence carry a 44 px target
  (class "tap", a nav ancestor, min-height >= 44, or height >= 44)

Usage: python3 tools/token_audit.py design/*.dc.html   (exit code 1 if any issue)
The in-browser audit used by QA-12 checks computed styles; this is the pre-review static check.
"""
import re, sys
from html.parser import HTMLParser

ROLES = {'display': (96, 52), 'h1': (64, 40), 'h2': (40, 28), 'h3': (22, 18), 'lead': (22, 18),
         'eyebrow': (12, 11), 'body': (17, 16), 'small': (14, 13), 'figure-xl': (44, 32), 'figure': (16, 15),
         'nav': (16, 15), 'badge': (12, 11), 'poster-title': (22, 18), 'wordmark': (28, 24),
         'te-display': (56, 36), 'te-h2': (32, 24), 'te-body': (18, 17), 'te-nav': (16, 15),
         'table-head': (14, 13)}
# role -> (font family, allowed weights)
FACE = {'display': ('Anton', {400}), 'h1': ('Anton', {400}), 'h2': ('Anton', {400}), 'figure-xl': ('Anton', {400}),
        'wordmark': ('Anton', {400}), 'poster-title': ('Anton', {400}),
        'h3': ('Inter', {600}), 'lead': ('Inter', {400}), 'eyebrow': ('Inter', {700}), 'body': ('Inter', {400}),
        'small': ('Inter', {400}), 'table-head': ('Inter', {600}), 'figure': ('Inter', {600}),
        'nav': ('Inter', {500, 600, 700}), 'badge': ('Inter', {700}),
        'te-display': ('Noto Sans Telugu', {800}), 'te-h2': ('Noto Sans Telugu', {600}),
        'te-body': ('Noto Sans Telugu', {400}), 'te-nav': ('Noto Sans Telugu', {600})}
LINE_HEIGHT = {'display': 0.95, 'h1': 1.0, 'h2': 1.1, 'h3': 1.3, 'lead': 1.5, 'eyebrow': 1.2, 'body': 1.6, 'small': 1.5,
               'figure-xl': 1.0, 'figure': 1.4, 'nav': 1.2, 'badge': 1.2, 'poster-title': 1.1, 'wordmark': 1.0,
               'te-display': 1.3, 'te-h2': 1.4, 'te-body': 1.7, 'te-nav': 1.2, 'table-head': 1.2}
BOLD_TAGS = {'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'b', 'strong', 'th'}
EMPHASIS = {'b', 'strong'}
SPACING = {0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 56, 64, 96}
COLOURS = {'08090D', '14141A', '1C1C24', 'F5F5F0', 'B8BBC4', '8A8D96', 'D4AF37', 'E5C35A', 'FF304F',
           '26262E', '6A6D76', '2A2210', '2FBF71', '0F2E1E', 'E8A33D', '3A2A12'}
VOID = {'br', 'img', 'input', 'meta', 'link', 'hr'}
SKIP = {'script', 'style', 'title', 'head', 'svg', 'path', 'circle', 'rect'}


class Audit(HTMLParser):
    def __init__(self, mobile):
        super().__init__()
        self.mobile, self.stack, self.issues, self.skip = mobile, [], [], 0

    def ctx(self):
        return self.stack[-1] if self.stack else {'role': None, 'nav': False, 'tap': False, 'family': 'Inter', 'weight': 400, 'text_checked': set()}

    def handle_starttag(self, tag, attrs):
        if tag in SKIP:
            self.skip += 1
            return
        a = dict(attrs)
        st = a.get('style') or ''
        p = self.ctx()
        role = a.get('data-token') or p['role']
        line = self.getpos()[0]
        if a.get('data-token') and a['data-token'] not in ROLES:
            self.issues.append((line, tag, f"unknown role {a['data-token']}"))
        m = re.search(r'font-size:(\d+)px', st)
        if m:
            v = int(m.group(1))
            if role not in ROLES:
                self.issues.append((line, tag, f'font-size {v}px without a role'))
            elif v != ROLES[role][1 if self.mobile else 0]:
                self.issues.append((line, tag, f'role {role} expects {ROLES[role][1 if self.mobile else 0]}px, got {v}px'))
        for prop in re.findall(r'(?:padding|margin|gap)(?:-[a-z]+)?:([^;]+)', st):
            for v in re.findall(r'(-?\d+)px', prop):
                if abs(int(v)) not in SPACING:
                    self.issues.append((line, tag, f'spacing {v}px off scale'))
        for c in re.findall(r'#([0-9A-Fa-f]{6})', st):
            if c.upper() not in COLOURS:
                self.issues.append((line, tag, f'colour #{c} not a token'))
        for r in re.findall(r'border-radius:(\d+)px', st):
            if int(r) not in (12, 16, 999):
                self.issues.append((line, tag, f'radius {r}px'))
        fam = p['family']
        fm = re.search(r"font-family:\s*'?([A-Za-z ]+?)'?\s*[,;]", st + ';')
        if fm and 'inherit' not in fm.group(1):
            fam = fm.group(1).strip()
        weight = 700 if tag in BOLD_TAGS else p['weight']
        wm = re.search(r'font-weight:\s*(\d+)', st)
        if wm:
            weight = int(wm.group(1))
        lh = p.get('lh')
        lm = re.search(r'line-height:\s*([0-9.]+)', st)
        if a.get('data-token') and not lm:
            lh = None
        if lm:
            lh = float(lm.group(1))
        nav = p['nav'] or tag == 'nav'
        cls = a.get('class') or ''
        big = re.search(r'(min-height|height):\s*(\d+)px', st)
        tap = 'tap' in cls.split() or 'card' in cls.split() or nav or (big and int(big.group(2)) >= 44)
        if tag in ('a', 'button', 'input') and not tap and 'data-inline' not in a and 'skip' not in cls:
            self.issues.append((line, tag, 'interactive element without a 44 px target: ' + (self.get_starttag_text() or '')[:90]))
        node = {'role': role, 'nav': nav, 'tap': tap, 'family': fam, 'weight': weight, 'tag': tag, 'lh': lh}
        if tag not in VOID:
            self.stack.append(node)
        elif tag == 'input' and role is None and a.get('type') != 'hidden':
            self.issues.append((line, tag, 'input without a role'))

    def handle_endtag(self, tag):
        if tag in SKIP:
            self.skip -= 1
            return
        if tag not in VOID and self.stack:
            self.stack.pop()

    def handle_data(self, data):
        if self.skip or not data.strip() or '{{' in data and data.strip().startswith('{{') is False:
            pass
        if self.skip or not data.strip():
            return
        c = self.ctx()
        if c['role'] is None:
            self.issues.append((self.getpos()[0], 'text', f'text without a role: {data.strip()[:40]!r}'))
            return
        if c['role'] in FACE:
            fam, weights = FACE[c['role']]
            ok_weight = c['weight'] in weights or (c.get('tag') in EMPHASIS and c['weight'] >= 600)
            if c['family'] != fam:
                self.issues.append((self.getpos()[0], 'text', f"role {c['role']} expects {fam}, got {c['family']}: {data.strip()[:30]!r}"))
            exp_lh = LINE_HEIGHT.get(c['role'])
            if exp_lh is not None and (c.get('lh') is None or abs(c['lh'] - exp_lh) > 0.001):
                self.issues.append((self.getpos()[0], 'text', f"role {c['role']} expects line-height {exp_lh}, got {c.get('lh')}: {data.strip()[:30]!r}"))
            if not ok_weight:
                self.issues.append((self.getpos()[0], 'text', f"role {c['role']} expects weight {sorted(weights)}, got {c['weight']}: {data.strip()[:30]!r}"))


def main(paths):
    total = 0
    for path in paths:
        html = open(path, encoding='utf-8').read()
        body = html.split('<x-dc>', 1)[-1].split('</x-dc>', 1)[0]
        body = re.sub(r'<helmet>.*?</helmet>', '', body, flags=re.S)
        a = Audit('Mobile' in path)
        a.feed(body)
        helmet = re.search(r'<helmet>(.*?)</helmet>', html, re.S)
        used = set(re.findall(r'data-token="([^"]+)"', body))
        for r in sorted(used):
            if not helmet or f'[data-token="{r}"]' not in helmet.group(1) or 'line-height' not in helmet.group(1):
                a.issues.append((0, 'helmet', f'no line-height rule for role {r}'))
        print(f'== {path}: {len(a.issues)} issue(s)')
        for i in a.issues:
            print('  line', *i)
        total += len(a.issues)
    sys.exit(1 if total else 0)


if __name__ == '__main__':
    main(sys.argv[1:])

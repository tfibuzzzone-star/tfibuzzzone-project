"""Static token audit for design mockups (`design/*.dc.html`).

Checks against docs/plan/01-design-system.md:
- every element that holds visible text has a data-token role (its own or inherited)
- font-size matches that role at the mockup's width (mobile if the file name contains "Mobile")
- spacing (padding / margin / gap) is on the spacing scale
- colours are tokens; radius is 12, 16 or 999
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
         'te-display': (56, 36), 'te-h2': (32, 24), 'te-body': (18, 17), 'te-nav': (16, 15)}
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
        return self.stack[-1] if self.stack else {'role': None, 'nav': False, 'tap': False}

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
        nav = p['nav'] or tag == 'nav'
        cls = a.get('class') or ''
        big = re.search(r'(min-height|height):\s*(\d+)px', st)
        tap = 'tap' in cls.split() or 'card' in cls.split() or nav or (big and int(big.group(2)) >= 44)
        if tag in ('a', 'button', 'input') and not tap and 'data-inline' not in a and 'skip' not in cls:
            self.issues.append((line, tag, 'interactive element without a 44 px target: ' + (self.get_starttag_text() or '')[:90]))
        node = {'role': role, 'nav': nav, 'tap': tap}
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
        if self.ctx()['role'] is None:
            self.issues.append((self.getpos()[0], 'text', f'text without a role: {data.strip()[:40]!r}'))


def main(paths):
    total = 0
    for path in paths:
        html = open(path, encoding='utf-8').read()
        body = html.split('<x-dc>', 1)[-1].split('</x-dc>', 1)[0]
        body = re.sub(r'<helmet>.*?</helmet>', '', body, flags=re.S)
        a = Audit('Mobile' in path)
        a.feed(body)
        print(f'== {path}: {len(a.issues)} issue(s)')
        for i in a.issues:
            print('  line', *i)
        total += len(a.issues)
    sys.exit(1 if total else 0)


if __name__ == '__main__':
    main(sys.argv[1:])

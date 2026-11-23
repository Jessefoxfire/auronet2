"""Validate the imported HTML allowlist before it can reach a browser HTML sink."""
from html.parser import HTMLParser
from urllib.parse import urlsplit
from pathlib import Path
import json
class Audit(HTMLParser):
    allowed={'p','h2','h3','h4','ul','ol','li','strong','b','em','i','br','blockquote','table','thead','tbody','tr','td','th','a','hr','img','sup','sub'}
    def handle_starttag(self, tag, attrs):
        assert tag in self.allowed, ('Unsafe tag',tag)
        allowed={'href','target','rel','data-external'} if tag=='a' else {'src','alt','loading'} if tag=='img' else set()
        for name,value in attrs:
            assert name in allowed, ('Unsafe attribute',name)
            if name in {'href','src'}:
                url=urlsplit(value)
                assert url.scheme in {'','https','http','mailto'}, ('Unsafe URL',value)
                assert not value.startswith('//'), ('Protocol-relative URL',value)
    def handle_startendtag(self, tag, attrs):self.handle_starttag(tag,attrs)
lib=json.loads(Path('web/assets/references.json').read_text())
for doc in lib['pages'].values():Audit(convert_charrefs=True).feed(doc['html'])
print(f"Validated {len(lib['pages'])} imported reference records")

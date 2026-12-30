"""Transcribe the reviewed Markdown into editable defaults without rewriting text."""
import json
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
markdown = (root / 'docs/content/website-content.en.md').read_text()
chunks = re.split(r'^## Page \d+:.*$', markdown, flags=re.M)[1:]
slugs = ['support', 'privacy-policy', 'terms-of-service']
anchors = [
    ['organizer', 'contact', 'faq'],
    ['controller', 'information', 'purposes', 'providers', 'rights'],
    ['booking', 'refund-policy', 'transfers', 'admission'],
]
assert len(chunks) == 3
pages = {}
for slug, chunk, ids in zip(slugs, chunks, anchors):
    title = re.search(r'\* \*\*Title:\*\* (.+)', chunk).group(1)
    subtitle = re.search(r'\* \*\*Subtitle:\*\* (.+)', chunk)
    headings = list(re.finditer(r'^#{3,4} (\d+\. .+)$', chunk, re.M))
    assert len(headings) == len(ids)
    sections = []
    for index, heading in enumerate(headings):
        end = headings[index + 1].start() if index + 1 < len(headings) else len(chunk)
        body = re.sub(r'\n---\s*$', '', chunk[heading.end():end].strip()).strip()
        sections.append({'id': ids[index], 'title': heading.group(1), 'body': body})
    pages[slug] = {
        'title': title,
        'subtitle': subtitle.group(1) if subtitle else ('Service Provider: TAKRA CO., LTD.' if slug == 'terms-of-service' else ''),
        'effectiveDate': '2026-11-29' if slug == 'privacy-policy' else '',
        'contactEmail': 'contact@yipengchiangmaifest.com' if slug == 'support' else '',
        'contactPhone': '+66 (0) 80-394-0408' if slug == 'support' else '',
        'sections': sections,
    }
(root / 'shared/websiteDefaults.ts').write_text(
    '// Transcribed from docs/content/website-content.en.md. Keep wording intact.\n'
    + 'export const websiteDefaults = ' + json.dumps(pages, ensure_ascii=False, indent=4) + '\n'
)
policy = root / 'shared/websiteContent.ts'
source = policy.read_text()
if '// Drafts only.' in source:
    source = source[:source.index('// Drafts only.')]
    policy.write_text("import { websiteDefaults } from './websiteDefaults.ts'\n" + source
        + '// Defaults remain drafts until explicitly published by an owner.\n'
        + 'export const websiteDrafts: Record<WebsitePageSlug, WebsiteContent> = websiteDefaults\n')
print('Imported all 3 pages:', {slug: len(page['sections']) for slug, page in pages.items()})
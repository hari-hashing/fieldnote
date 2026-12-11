#!/usr/bin/env python3
import json,re,subprocess,sys
import xml.etree.ElementTree as ET
from pathlib import Path
R=Path(__file__).resolve().parents[1]
def load(n):return json.loads((R/n).read_text(encoding='utf-8'))
def main():
 bins=load('data/taxonomy.json');db=load('data/papers.json');ideas=load('data/opportunities.json');manifest=load('data/manifest.json')
 assert len(bins)==11 and len({x['id'] for x in bins})==11
 papers=db if isinstance(db,list) else db.get('papers',[]);ids=set();valid={x['id'] for x in bins}
 for p in papers:
  assert p.get('title');key=str(p.get('id') or p['title']);assert key not in ids;ids.add(key)
  assert not p.get('primary_bin') or p['primary_bin'] in valid
 assert isinstance(ideas.get('opportunities',[]),list);assert isinstance(manifest.get('archives',[]),list)
 html=(R/'index.html').read_text(encoding='utf-8')
 for term in ('canonical','application/ld+json','newsletter-form','theme-select','font-select'):assert term in html,term
 subprocess.run([sys.executable,str(R/'scripts/build_site.py')],check=True)
 for f in ('index.html','privacy.html','robots.txt','sitemap.xml','feed.xml','assets/preferences.js','assets/newsletter.js','data/papers.json','papers'):
  assert (R/'_site'/f).exists(),f
 ET.parse(R/'_site'/'sitemap.xml');feed_tree=ET.parse(R/'_site'/'feed.xml')
 for item in feed_tree.getroot().findall('{http://www.w3.org/2005/Atom}entry'):
  updated=item.find('{http://www.w3.org/2005/Atom}updated').text
  assert 'T' in updated and updated.endswith('Z'), 'Atom updated timestamps must be RFC3339 UTC date-times'
 assert len(list((R/'_site'/'papers').glob('*/index.html'))) == len(papers), 'One indexable page should be built per paper'
 # Site layout: React landing page at /, the original atlas at /atlas/
 landing_html=(R/'_site'/'index.html').read_text(encoding='utf-8')
 assert re.search(r'(src|href)="\./app/[^"]+\.js"',landing_html), '_site/index.html must load the ./app/ bundles'
 atlas=(R/'_site'/'atlas'/'index.html').read_text(encoding='utf-8')
 assert re.search(r'<head[^>]*>\s*<base href="\.\./">',atlas), 'atlas/index.html needs <base href="../"> first in <head>'
 assert atlas.count('href="./"')>=2, 'atlas needs links back to the landing page (brand + Home)'
 for term in ('newsletter-form','theme-select','font-select','/atlas/"'):assert term in atlas,term
 for page in (R/'_site'/'papers').glob('*/index.html'):
  assert 'href="../../atlas/"' in page.read_text(encoding='utf-8'), f'{page} must link back to ../../atlas/'
 assert any(loc.text.endswith('/atlas/') for loc in ET.parse(R/'_site'/'sitemap.xml').getroot().iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')), 'sitemap must list /atlas/'
 # landing.json: the landing page's only data file (contract in build_site.landing_data)
 assert (R/'_site'/'data'/'landing.json').exists(), 'landing.json must be built'
 landing=json.loads((R/'_site'/'data'/'landing.json').read_text(encoding='utf-8'))
 assert set(landing)=={'stats','cards','bins','bridges'}, sorted(landing)
 assert set(landing['stats'])=={'papers','bins','opps'} and all(isinstance(v,int) for v in landing['stats'].values())
 assert 0<len(landing['cards'])<=8, len(landing['cards'])
 for c in landing['cards']:
  assert set(c)=={'id','title','bin','bin_index','year','abstract'}, sorted(c)
  assert isinstance(c['bin_index'],int) and 0<=c['bin_index']<len(bins), c
  assert c['bin']==bins[c['bin_index']]['name'] and len(c['title'])<95, c
 assert len(landing['bins'])==len(bins) and [b['id'] for b in landing['bins']]==[b['id'] for b in bins]
 assert sum(b['count'] for b in landing['bins'])==sum(1 for p in papers if p.get('primary_bin') in valid)
 assert len(landing['bridges'])<=16
 for a,b,n in landing['bridges']:
  assert 0<=a<b<len(bins) and isinstance(n,int) and n>0, (a,b,n)
 assert [n for *_,n in landing['bridges']]==sorted((n for *_,n in landing['bridges']),reverse=True), 'bridges sorted by count'
 workflow=(R/'.github/workflows/research-atlas.yml').read_text(encoding='utf-8')
 assert 'pull_request:' in workflow and 'actions/deploy-pages@v4' in workflow and "github.event.pull_request.head.sha || 'main'" in workflow
 worker=(R/'newsletter/worker.js').read_text(encoding='utf-8')
 for endpoint in ("'/subscribe'", "'/verify'", "'/unsubscribe'", "'/health'"): assert endpoint in worker
 assert 'Idempotency-Key' in worker and 'WORKER_URL' in worker
 print(f'OK: {len(bins)} bins, {len(papers)} papers, {len(ideas.get("opportunities",[]))} opportunities')
if __name__=='__main__':main()

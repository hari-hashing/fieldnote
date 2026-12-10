#!/usr/bin/env python3
"""Build Fieldnote's crawlable static site and per-paper landing pages."""
from pathlib import Path
import ast, datetime as dt, html, json, os, re, shutil, hashlib, sys
from xml.etree.ElementTree import Element, SubElement, ElementTree
ROOT=Path(__file__).resolve().parents[1]; OUT=ROOT/'_site'
SITE=os.environ.get('FIELDNOTE_SITE_URL','https://hari-hashing.github.io/fieldnote').rstrip('/')
def read(path,default):
 try:return json.loads(path.read_text(encoding='utf-8'))
 except (OSError,json.JSONDecodeError):return default
def slug(s):return (re.sub(r'[^a-z0-9]+','-',s.lower()).strip('-')[:78].strip('-') or 'paper')
def atom_time(value):
 value=str(value or '').strip()
 if not value:return dt.datetime.now(dt.timezone.utc).isoformat().replace('+00:00','Z')
 try:
  parsed=dt.datetime.fromisoformat(value.replace('Z','+00:00'))
  if parsed.tzinfo is None:parsed=parsed.replace(tzinfo=dt.timezone.utc)
  return parsed.astimezone(dt.timezone.utc).isoformat().replace('+00:00','Z')
 except ValueError:return dt.datetime.now(dt.timezone.utc).isoformat().replace('+00:00','Z')
def paper_html(p,canonical):
 title=str(p.get('title') or 'Research paper'); abstract=str(p.get('abstract') or p.get('contribution') or 'Abstract not indexed.')
 authors=str(p.get('authors') or 'Authors not indexed'); paper_url=str(p.get('paper_url') or SITE)
 data={'@context':'https://schema.org','@type':'ScholarlyArticle','headline':title,'author':[{'@type':'Person','name':x.strip()} for x in authors.split(',') if x.strip()],'datePublished':p.get('first_published') or None,'url':canonical,'sameAs':paper_url,'description':abstract[:500],'isAccessibleForFree':True}
 esc=lambda x:html.escape(str(x),quote=True)
 code=p.get('code_url'); code_link=f'<p><a href="{esc(code)}" rel="nofollow">Official code/project ↗</a></p>' if code else ''
 return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{esc(title)} | Fieldnote</title><meta name="description" content="{esc(abstract[:300])}"><meta name="robots" content="index,follow"><link rel="canonical" href="{esc(canonical)}"><link rel="stylesheet" href="../../assets/styles.css"><script type="application/ld+json">{json.dumps(data,ensure_ascii=False).replace('<','\\\\u003c')}</script></head><body><main style="max-width:900px;margin:8vh auto;padding:24px"><p><a href="../../atlas/">← Fieldnote Research Atlas</a></p><p class="eyebrow">RESEARCH PAPER · {esc(p.get('first_published',''))}</p><h1>{esc(title)}</h1><p>{esc(authors)}</p><p>{esc(p.get('venue','Venue not verified'))}</p><h2>Abstract / indexed summary</h2><p style="line-height:1.85">{esc(abstract)}</p><p><a href="{esc(paper_url)}" rel="nofollow">Open primary paper source ↗</a></p>{code_link}<p>Research classification: {esc(p.get('primary_bin','Unclassified'))}</p></main></body></html>"""
# ── Landing page data ────────────────────────────────────────────────────────
# _site/data/landing.json is the ONLY file the landing route fetches (never
# papers.json). Its shape is the contract with web/src/lib/landing.ts:
#   {"stats":   {"papers": int, "bins": int, "opps": int},
#    "cards":   [{"id", "title", "bin", "bin_index", "year", "abstract"}],
#    "bins":    [{"id", "name", "count"}],
#    "bridges": [[binA_index, binB_index, count]]}
# The Vite dev server serves the same JSON by running
# `build_site.py --landing-json`, so this function is the single source.
LANDING_CARDS=8; LANDING_BRIDGES=16
CARD_TITLE_MAX=95; CARD_ABSTRACT_MIN=200; CARD_ABSTRACT_MAX=1400; CARD_ABSTRACT_TRIM=230

def _bin_list(value):
 """secondary_bins is usually a list, but may be stored as a stringified
 Python/JSON list. Parse it safely (json, then ast.literal_eval; never eval)."""
 if isinstance(value,(list,tuple)):return [str(x) for x in value]
 if isinstance(value,str) and value.strip():
  for parse in (json.loads,ast.literal_eval):
   try:parsed=parse(value)
   except (ValueError,SyntaxError,TypeError,MemoryError,RecursionError):continue
   if isinstance(parsed,(list,tuple)):return [str(x) for x in parsed]
   if isinstance(parsed,str):return [parsed]
 return []

def trim_abstract(text,limit=CARD_ABSTRACT_TRIM):
 """Cut at the last word boundary at or before `limit` chars and add an ellipsis."""
 text=' '.join(str(text).split())
 if len(text)<=limit:return text
 cut=text[:limit+1]; space=cut.rfind(' ')
 head=cut[:space] if space>limit*0.6 else text[:limit]
 return head.rstrip(' ,;:.-–—(')+'…'

def landing_data(root=ROOT):
 taxonomy=read(root/'data'/'taxonomy.json',[])
 pdb=read(root/'data'/'papers.json',{'papers':[]})
 papers=pdb if isinstance(pdb,list) else pdb.get('papers',[])
 opps=read(root/'data'/'opportunities.json',{}).get('opportunities',[])
 index={b['id']:i for i,b in enumerate(taxonomy)}

 counts=[0]*len(taxonomy); pairs={}
 for p in papers:
  a=index.get(p.get('primary_bin'))
  if a is None:continue
  counts[a]+=1
  for b in {index.get(s) for s in _bin_list(p.get('secondary_bins'))}:
   if b is None or b==a:continue
   key=(min(a,b),max(a,b)); pairs[key]=pairs.get(key,0)+1
 bridges=[[a,b,n] for (a,b),n in sorted(pairs.items(),key=lambda kv:(-kv[1],kv[0]))[:LANDING_BRIDGES]]

 def qualifies(p):
  title=str(p.get('title') or '').strip(); abstract=str(p.get('abstract') or '').strip()
  return p.get('primary_bin') in index and 0<len(title)<CARD_TITLE_MAX and CARD_ABSTRACT_MIN<=len(abstract)<=CARD_ABSTRACT_MAX
 # newest first; ties broken by id so the pick is deterministic
 pool=sorted((p for p in papers if qualifies(p)),key=lambda p:str(p.get('id') or p.get('title')))
 pool.sort(key=lambda p:str(p.get('first_published') or ''),reverse=True)
 picks=[]; used_bins=set()
 for p in pool:  # the latest qualifying paper in each bin, newest bins first
  if p['primary_bin'] not in used_bins:used_bins.add(p['primary_bin']); picks.append(p)
 picks=picks[:LANDING_CARDS]
 for p in pool:  # fewer than 8 bins qualify: fill with the next newest papers
  if len(picks)>=LANDING_CARDS:break
  if not any(p is q for q in picks):picks.append(p)

 def year(p):
  if isinstance(p.get('year'),int):return p['year']
  m=re.match(r'(\d{4})',str(p.get('first_published') or ''))
  return int(m.group(1)) if m else None
 cards=[{'id':str(p.get('id') or p['title']),'title':str(p['title']).strip(),'bin':taxonomy[index[p['primary_bin']]]['name'],
         'bin_index':index[p['primary_bin']],'year':year(p),'abstract':trim_abstract(p['abstract'])} for p in picks]
 return {'stats':{'papers':len(papers),'bins':len(taxonomy),'opps':len(opps)},
         'cards':cards,
         'bins':[{'id':b['id'],'name':b['name'],'count':counts[i]} for i,b in enumerate(taxonomy)],
         'bridges':bridges}

# ── Site layout ──────────────────────────────────────────────────────────────
#   /          the React landing page (web/dist, built by `npm --prefix web run build`)
#   /atlas/    the original atlas: the repo-root index.html, unchanged except for
#              <base href="../"> (so assets/, data/ and papers/ still resolve) and its canonical URL
WEB_DIST=ROOT/'web'/'dist'

def atlas_html(src):
 head=re.search(r'<head(\s[^>]*)?>',src,re.I)
 if not head or len(re.findall(r'<head(\s[^>]*)?>',src,re.I))!=1:raise SystemExit('build_site: index.html must have exactly one <head>')
 if re.search(r'<base\b',src,re.I):raise SystemExit('build_site: index.html already has a <base>; refusing to add another')
 out=src[:head.end()]+'<base href="../">'+src[head.end():]
 out,n=re.subn(r'(<link\s+rel="canonical"\s+href=")[^"]*(")',lambda m:m.group(1)+SITE+'/atlas/'+m.group(2),out)
 if n!=1:raise SystemExit(f'build_site: expected one canonical link in index.html, found {n}')
 return out

def main():
 if not (WEB_DIST/'index.html').is_file():
  raise SystemExit(f'build_site: {WEB_DIST} is missing or has no index.html. Build the landing page first: npm --prefix web ci && npm --prefix web run build')
 if OUT.exists():shutil.rmtree(OUT)
 shutil.copytree(WEB_DIST,OUT)  # landing page at the site root
 (OUT/'atlas').mkdir()
 (OUT/'atlas'/'index.html').write_text(atlas_html((ROOT/'index.html').read_text(encoding='utf-8')),encoding='utf-8')
 for name in ('privacy.html','robots.txt','README.md','LICENSE'):
  if (ROOT/name).exists():shutil.copy2(ROOT/name,OUT/name)
 for name in ('assets','docs'):
  if (ROOT/name).exists():shutil.copytree(ROOT/name,OUT/name)
 dataout=OUT/'data';dataout.mkdir()
 for name in ('taxonomy.json','papers.json','opportunities.json','manifest.json'):
  shutil.copy2(ROOT/'data'/name,dataout/name)
 if (ROOT/'data'/'archives').exists():shutil.copytree(ROOT/'data'/'archives',dataout/'archives')
 (dataout/'landing.json').write_text(json.dumps(landing_data(),ensure_ascii=False,separators=(',',':')),encoding='utf-8')
 pdb=read(ROOT/'data'/'papers.json',{'papers':[]});papers=pdb if isinstance(pdb,list) else pdb.get('papers',[]);stamp=pdb.get('generated_at','') if isinstance(pdb,dict) else ''
 urls=[SITE+'/',SITE+'/atlas/',SITE+'/privacy.html'];seen=set();feeditems=[]
 for p in sorted(papers,key=lambda x:str(x.get('first_published') or ''),reverse=True):
  title=str(p.get('title') or '').strip();pid=str(p.get('id') or title)
  if not title or pid in seen:continue
  seen.add(pid);suffix=hashlib.sha256(pid.encode('utf-8')).hexdigest()[:10];slugid=slug(title)[:64].rstrip('-')+'-'+suffix;url=SITE+'/papers/'+slugid+'/'
  dest=OUT/'papers'/slugid;dest.mkdir(parents=True,exist_ok=True);(dest/'index.html').write_text(paper_html(p,url),encoding='utf-8');urls.append(url)
  if len(feeditems)<50:feeditems.append(p)
 root=Element('urlset',xmlns='http://www.sitemaps.org/schemas/sitemap/0.9')
 for u in urls:
  n=SubElement(root,'url');SubElement(n,'loc').text=u
  if stamp:SubElement(n,'lastmod').text=stamp[:10]
 ElementTree(root).write(OUT/'sitemap.xml',encoding='utf-8',xml_declaration=True)
 feed=Element('feed',xmlns='http://www.w3.org/2005/Atom');SubElement(feed,'title').text='Fieldnote — Embodied AI Research Atlas';SubElement(feed,'id').text=SITE+'/';SubElement(feed,'updated').text=stamp or dt.datetime.now(dt.timezone.utc).isoformat();SubElement(feed,'link',href=SITE+'/feed.xml',rel='self',type='application/atom+xml');SubElement(feed,'link',href=SITE+'/')
 for p in feeditems:
  e=SubElement(feed,'entry');SubElement(e,'title').text=str(p.get('title') or 'Research paper');SubElement(e,'id').text=str(p.get('paper_url') or p.get('id') or '');SubElement(e,'link',href=str(p.get('paper_url') or SITE));SubElement(e,'updated').text=atom_time(p.get('latest_revision') or p.get('first_published') or stamp);SubElement(e,'summary').text=str(p.get('abstract') or '')[:1600]
 ElementTree(feed).write(OUT/'feed.xml',encoding='utf-8',xml_declaration=True)
 (OUT/'.nojekyll').write_text('',encoding='utf-8');print(f'Built {len(papers)} indexed paper pages and {len(urls)} sitemap URLs in {OUT}')
if __name__=='__main__':
 if sys.argv[1:]==['--landing-json']:sys.stdout.buffer.write(json.dumps(landing_data(),ensure_ascii=False,separators=(',',':')).encode('utf-8'))
 else:main()

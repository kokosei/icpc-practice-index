import json, re, time, urllib.request, concurrent.futures, pathlib
from lxml import html
HOST='https://oj.qiuly.org'
def fetch(id):
    for base in [HOST,'https://relia.uk',HOST]:
        try:
            req=urllib.request.Request(f'{base}/category/{id}',headers={'User-Agent':'ICPC Practice Index / public category metadata'})
            with urllib.request.urlopen(req,timeout=12) as res: tree=html.fromstring(res.read())
            table=tree.xpath('//table[contains(@class,"category-admin-table")]')
            if not table and tree.xpath('//h2[contains(.,"Category:")]'): return []
            if not table: raise ValueError('no table')
            out=[]
            for tr in [r for t in table for r in t.xpath('.//tbody/tr')]:
                td=tr.xpath('./td')
                a=td[0].xpath('./a')[0]
                name=' '.join(a.text_content().split()); href=a.get('href')
                m=re.fullmatch(r'/(category|contest)/(\d+)',href)
                if not m: continue
                badges=[' '.join(x.text_content().split()) for x in td[1].xpath('.//span[contains(@class,"badge")]')]
                out.append([m[1],int(m[2]),name,badges,int(td[3].text_content().strip() or 0)])
            return out
        except Exception as e: err=e
    raise RuntimeError(f'{id}: {err}')
paths={2:[]}; queue=[(2,[])]; cats={}; contests={}; errors=[]
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
    while queue:
        batch=queue[:16]; queue=queue[16:]
        futures={pool.submit(fetch,i):(i,p) for i,p in batch}
        for future in concurrent.futures.as_completed(futures):
            i,p=futures[future]
            try: rows=future.result()
            except Exception as e: errors.append(str(e));print('ERROR',e,flush=True);continue
            cats[i]={'id':i,'path':p}
            for kind,j,name,badges,count in rows:
                if kind=='category':
                    if j not in paths: paths[j]=p+[name];queue.append((j,p+[name]))
                else:
                    c=contests.setdefault(j,{'id':j,'name':name,'labels':badges,'count':count,'paths':[],'categories':[]})
                    c['paths'].append(p); c['categories'].append(i)
            print(i,'/'.join(p),len(rows),'total',len(contests),flush=True)
        pathlib.Path('public/catalog.json').write_text(json.dumps({'date':'2026-12-26','contests':list(contests.values()),'categories':list(cats.values()),'errors':errors},ensure_ascii=False))
print('DONE',len(contests),len(cats),errors)

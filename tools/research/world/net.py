import json,urllib.request,urllib.parse,urllib.error,time,hashlib,os,re
C=os.path.dirname(os.path.abspath(__file__))+"/cache"; os.makedirs(C,exist_ok=True)
def get(url,tries=6,raw=False):
    f=C+"/"+hashlib.md5(url.encode()).hexdigest()
    if not os.path.exists(f):
        for w in range(tries):
            try:
                r=urllib.request.Request(url,headers={"User-Agent":"research-script/1.0"})
                b=urllib.request.urlopen(r,timeout=25).read(); open(f+".t","wb").write(b); os.replace(f+".t",f); time.sleep(.35); break
            except urllib.error.HTTPError as e:
                if e.code==404: raise
                time.sleep(min(int(e.headers.get("Retry-After") or 2),6))
            except Exception: time.sleep(2)
        else: raise RuntimeError("no answer "+url)
    b=open(f,"rb").read()
    return b if raw else b.decode()
def api(**p): return json.loads(get("https://en.wikipedia.org/w/api.php?"+urllib.parse.urlencode(p|{"format":"json","formatversion":2})))
from bs4 import BeautifulSoup
def page(t): return get("https://en.wikipedia.org/wiki/"+urllib.parse.quote(t.replace(" ","_"),safe="(),'_-:/"))
def links(t):
    s=BeautifulSoup(page(t),"lxml").select_one("#mw-content-text")
    return list(dict.fromkeys(a["title"] for a in s.select("a[title]") if "/wiki/" in a.get("href","") and ":" not in a["href"].split("/wiki/")[1]))

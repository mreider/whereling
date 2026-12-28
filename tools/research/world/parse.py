import os,sys,re,json
os.environ["WHERELING_DATA"]=os.path.dirname(os.path.abspath(__file__))+"/../wd"
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))+"/..")
import lookup as L
from net import *
from fetch_list import P
from concurrent.futures import ProcessPoolExecutor
EX={"People's Republic of China":"CN","China, People's Republic of":"CN","Mainland China":"CN","Republic of Ireland":"IE","Kingdom of the Netherlands":"NL","Georgia (country)":"GE","The Gambia":"GM","The Bahamas":"BS","Federated States of Micronesia":"FM","Republic of China":"TW","Vatican City":"VA","Holy See":"VA","State of Palestine":"PS","Palestine":"PS","São Tomé and Príncipe":"ST","Swaziland":"SZ","Cape Verde":"CV","UAE":"AE","UK":"GB","Czechia":"CZ","DR Congo":"CD","St. Lucia":"LC","Côte d'Ivoire":"CI"}
def cc(t):
    t=re.sub(r"\[.*?\]|\(.*?\)|[*†‡§]","",t).strip()
    if not t or len(t)>45 or "Western Sahara"==t: return None
    return EX.get(t) or L.country(t)
def cellc(td):
    c=cc(td.get_text(" ",strip=True))
    if c: return c
    for a in td.select("a[title]"):
        t=a["title"]
        c=EX.get(t) or cc(a.get_text(" ",strip=True)) or cc(t)
        if c: return c
        m=re.search(r"(?:in|of|from) (?:the )?([A-Z].*)$",t)
        if m and cc(m[1]): return cc(m[1])
def go(t):
    try: s=BeautifulSoup(page(t),"lxml")
    except Exception: return t,None
    out=[]
    for tb in s.select("table.wikitable, table.sortable"):
        for x in tb.select("sup,style,script,.reference,[style*='display:none']"): x.decompose()
        head=[];rows=[];span={}
        for tr in tb.select("tr"):
            cells=[];i=0;src=tr.find_all(["td","th"],recursive=False);k=0
            while k<len(src) or i in span:
                if i in span and span[i][0]>0:
                    span[i][0]-=1; cells.append(span[i][1]); 
                    if span[i][0]==0: del span[i]
                    i+=1; continue
                if k>=len(src): break
                td=src[k];k+=1
                try: rs=int(td.get("rowspan",1)or 1);cs=int(td.get("colspan",1)or 1)
                except: rs=cs=1
                for _ in range(min(cs,30)):
                    cells.append(td)
                    if rs>1: span[i]=[rs-1,td]
                    i+=1
            if not cells: continue
            if all(c.name=="th" for c in cells) or not tr.find("td"): head.append([c.get_text(" ",strip=True)[:40] for c in cells]); continue
            code=None
            for c in cells[:7]:
                code=cellc(c)
                if code: break
            txt=[c.get_text(" ",strip=True)[:160] for c in cells]
            rows.append([code]+txt)
        n=len({r[0] for r in rows if r[0]})
        if n>=3:
            h=head[-1] if head else []
            if len(head)>1 and len(head[0])==len(head[-1]): h=[a if a==b else a+"/"+b for a,b in zip(head[0],head[-1])]
            out.append({"head":h,"rows":rows,"n":n})
    ti=s.select_one("h1"); return t,{"title":ti.get_text() if ti else t,"tables":out}
if __name__=="__main__":
    with ProcessPoolExecutor(4) as ex: D=dict(ex.map(go,P,chunksize=8))
    json.dump(D,open("tables.json","w"),ensure_ascii=False)
    print(sum(1 for v in D.values() if v and v["tables"]))

import sys,re,json,glob
import rank as R
from rank import *
from net import page
from bs4 import BeautifulSoup
X=lambda p:("List of countries by "+p[1:]) if p[0]=="~" else ("List of "+p[1:]) if p[0]=="^" else p
_T,_C,_M=R.T,R.C,R.M
T=lambda p,*a,**k:_T(X(p),*a,**k); C=lambda p,i,least=1:pick({c:n for c,n in _C(X(p),i)[0] if n>=least},top=250); M=lambda p,*a,**k:_M(X(p),*a,**k)
import ment
def P(p): return [],[]
def H(codes,p=None): return [(c,1) for c in codes.split()],[]
def TN():
    b=BeautifulSoup(page("Instant noodles"),"lxml").select("table.wikitable")[0]; v={}
    for t in b.select("tr")[1:]:
        c=[re.sub(r"\s+"," ",x.get_text(" ")).strip() for x in t.select("th,td")]
        k=[a for a,r in ment.RXC.items() if r.search(c[0])]; n=R.num(c[-1])
        if c[0]=="South Korea": k=["KR"]
        if n and k: v[k[0]]=n*1e6
    return pick(v,top=14)
USED=set()
MAJOR=set("US CN IN RU JP DE FR GB IT ES CA AU BR MX KR".split())
TX={}
def text(p):
    if p not in TX:
        s=BeautifulSoup(page(p),"lxml")
        for x in s.select("sup.reference,style,script"): x.decompose()
        TX[p]=re.sub(r"\s+"," ",s.select_one("#mw-content-text").get_text(" ")).replace("\u2212","-")
    return TX[p]
def read(f):
    rec=None
    for l in open(f):
        l=l.rstrip("\n")
        if l.startswith("# "):
            if rec: yield rec
            h=[x.strip() for x in l[2:].split("|")]; rec={"h":h,"!":{},"p":["",""]}
        elif l.startswith("! "): c,_,w=l[2:].partition("="); rec["!"][c.strip()]=w.strip()
        elif l[:2] in("= ","L ","w ","k ","r ","s ","f ","p ","d "): rec[l[0]]=l[2:].strip()
        elif l.strip(): print("??",l[:80])
    if rec: yield rec
def sv(n):
    f={"v":n,"m":n/1e6,"b":n/1e9,"k":n*1e3,"p":-n,"t":n/1e3}
    return f
def make(r):
    bad=[]; id,name,q,tag=r["h"]; e=r["="]
    rows_,near=eval(e); d=dict(rows_)
    for p in re.findall(r"[TCM]\(\"([^\"]+)\"",e): USED.add(X(p))
    lv={}; al=dict(x.split("=") for x in r.get("k","").split("; ") if x)
    for part in re.findall(r"(\w|\?|\+)=([A-Z ]+)",r.get("L","")):
        for c in part[1].split():
            if part[0]=="+": d[c]=0; continue
            if c not in L.NAME: bad.append("code "+c)
            if e.startswith("P(") and part[0] in "1234":
                if c in d: bad.append("twice "+c)
                d[c]=1
                if not any((re.compile(al[c]) if c in al else ment.RXC[c]).search(ment.text(p.strip())) for p in re.search(r'P\("([^"]+)"',e)[1].split(";")): bad.append("NOT IN PAGE "+c)
            if part[0]!="+" and c not in d and part[0] not in"x?": bad.append(f"{c} not in list")
            lv[c]=part[0]
    C_=[];Dq=[c for c,k in lv.items() if k=="?"]
    for c,n in d.items():
        if lv.get(c) in("x","?"): continue
        k=int(lv[c]) if lv.get(c,"") in "1234" and lv.get(c) else (2 if c in MAJOR else 3)
        w=r["!"].get(c) or (r["w"].format(**sv(n)) if r.get("w") else None)
        o={"code":c,"level":k}
        if w and (k>=3 or c in r["!"]): o["why"]=w
        if k>=3 and not w: bad.append(f"why {c}")
        C_.append(o)
    for c,w in r["!"].items():
        if c not in d and lv.get(c)!="?": bad.append(f"! {c} not in list")
    ds=[{"code":c,"why":r["!"].get(c) or r.get("d") or "Sources disagree on this one."} for c in Dq]
    if near and re.search(r"top=|,\d+\)$|,\d+,rev",e) and "nonear" not in r.get("L",""):
        cut=rows_[-1][1]
        for c,n in near[:2]:
            if c not in lv and cut and abs(n-cut)/max(abs(cut),1e-9)<.08: ds.append({"code":c,"why":"It came just outside the list."})
    ft=[x.strip() for x in r["f"].split("|",2)]
    ok=False
    if len(ft)!=3: bad.append("fact format")
    else:
        try: ok=all(re.search(x.strip(),text(ft[1]),re.I) for x in ft[2].split("++"))
        except Exception as ex: bad.append("page "+repr(ex)[:60])
        if ok and "-s" in sys.argv:
            t=text(ft[1]); m=re.search(ft[2].split("++")[0].strip(),t,re.I); print(f"* {id}: {ft[0]}\n    <- {t[max(0,m.start()-110):m.end()+110]}")
        if not ok:
            bad.append("NO PROOF "+ft[2]+" @"+ft[1])
    if len(tag)>30 or not re.search(" counts?$",tag): bad.append(f"tag {len(tag)} {tag}")
    if re.search("[\u2013\u2014]",json.dumps([r["h"],r["r"],r["s"],r.get("w",""),r["!"],ft[0],r["p"].split("|")[-1]],ensure_ascii=False)): bad.append("dash")
    if len(C_)<3: bad.append("few")
    C_.sort(key=lambda c:c["level"])
    n=[sum(c["level"]==k for c in C_) for k in (1,2,3,4)]
    if n[0]==0: bad.append("no level 1")
    return {"id":id,"name":name,"question":q,"tag":tag,"rule":r["r"],"countries":C_,"disputed":ds,"story":r["s"],"fact":ft[0],"page":ft[1] if len(ft)>1 else"","expr":e,"pic":r["p"]},n,bad
if __name__=="__main__":
    tot=[0]*4;ids=set();ok=0;nb=0
    for w in sys.argv[1].split(","):
        res=[]
        R_=list(read(f"records/{w}.txt"))
        from concurrent.futures import ThreadPoolExecutor
        def pre(r):
            try: page([x.strip() for x in r["f"].split("|",2)][1])
            except Exception: pass
        with ThreadPoolExecutor(4) as ex: list(ex.map(pre,R_))
        for r in R_:
            try: o,n,bad=make(r)
            except Exception as ex: print(r["h"][0],"FAIL",repr(ex)[:150]); nb+=1; continue
            if o["id"] in ids or glob.glob(f"../../../content/specimens/*/{o['id']}.json") and "-new" in sys.argv: bad.append("dup")
            ids.add(o["id"]); res.append(o); tot=[a+b for a,b in zip(tot,n)]
            if bad: nb+=1; print(o["id"],n,"; ".join(bad))
            elif "-v" in sys.argv: print(o["id"],n)
        json.dump(res,open(f"out/{w}.json","w"),ensure_ascii=False,indent=1); print(w,len(res),"levels",tot,"with problems",nb)

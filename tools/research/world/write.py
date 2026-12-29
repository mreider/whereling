"""Turns out/<wing>.json into records in content/specimens. A record without a picture stops it."""
import json,re,sys,glob,os,urllib.parse
from build import X
R=os.path.abspath(os.path.dirname(os.path.abspath(__file__))+"/../../..")
PICS=json.load(open(f"{R}/content/pictures.json"))
old={json.load(open(f))["specimen"] for w in("animals","plants","earth","gone","invaders") for f in glob.glob(f"{R}/content/specimens/{w}/*.json")}
sing=lambda s:re.sub(r"(oe)?s$",lambda m:"o" if m[1] else "",s)
SAME={"cocoa-top":"cacao","grapes":"grapes","pepper":"pepper","chilies":"chili","gold-trade":"gold","diamonds-trade":"diamond","sunflower-oil":"sunflower","palm-oil":"oil-palm","olive-oil":"olive","aluminum":"bauxite","hops-top":"hops","dates":"date-palm","national-lion":"lion","peanuts-top":"wild-peanuts","cotton-top":"wild-cotton","pistachio-top":"pistachio","chestnuts":"sweet-chestnut","uranium-power":"uranium",
 "mate":"yerba-mate","turkish-coffee":"coffee","mint-tea":"tea","butter-tea":"tea","cha-or-tea":"tea","tea-drinkers":"tea","banana-leaf":"banana","peanut-stew":"wild-peanuts","cassava-bread":"cassava","hummus":"chickpeas","rye-bread":"rye","cider":"apples","ice-wine":"wine","rakia":"plums","f1-champions":"grand-prix","nobel-books":"nobel","milk-drinkers":"milk","meat-eaters":"meat","less-meat":"meat","beer":"hops","dulce-de-leche":"milk","fermented-milk":"milk","sari":"clothes","best-foreign-film":"movies"}
def spec(i):
    if i in SAME: return SAME[i]
    b=re.sub(r"-(top|trade|export|share)$","",i)
    for x in(b,sing(b)):
        if x in old: return x
    return b if b!=i else i
def srcs(q):
    e=q["expr"]; out=[]
    if re.search(r"\bO(all|_)?\(",e): out.append(("owid","Our World in Data: energy data, 2023","https://github.com/owid/energy-data","CC BY 4.0"))
    P=[X(p) for p in re.findall(r"\b[TCM]\(\"([^\"]+)\"",e)]+re.findall(r"H\(\"[^\"]*\",\"([^\"]+)\"",e)
    P+=[p.strip() for q in re.findall(r"\bP\(\"([^\"]+)\"",e) for p in q.split(";")]+["Instant noodles"]*("TN()" in e)
    for n,p in enumerate(dict.fromkeys(P)): out.append((f"w{n+1}",)+wiki(p))
    return out
def wiki(p): return ("Wikipedia: "+p,"https://en.wikipedia.org/wiki/"+urllib.parse.quote(p.replace(" ","_"),safe="(),'_-:"),"CC BY-SA 4.0 (facts only, no text copied)")
if __name__=="__main__":
    bad=[];n=0;sp={}
    for w in sys.argv[1:] or("extremes","made","power","people","food","culture","language"):
        os.makedirs(f"{R}/content/specimens/{w}",exist_ok=True)
        for q in json.load(open(f"out/{w}.json")):
            S=srcs(q); ids=[s[0] for s in S]; main=ids
            if not S: bad.append(q["id"]+" no source"); continue
            f=wiki(q["page"]); hit=[s[0] for s in S if s[1]==f[0]]
            fid=hit[0] if hit else "fact"
            if not hit: S.append(("fact",)+f)
            pic=PICS.get(q["id"]); 
            if not pic: bad.append(q["id"]+" no picture"); continue
            o={"id":q["id"],"specimen":spec(q["id"]),"wing":w,"name":q["name"],"question":q["question"],"tag":q["tag"],"rule":q["rule"],
             "countries":[c|{"sources":main} for c in q["countries"]],"disputed":[c|{"sources":main} for c in q["disputed"]],"ruledOut":[],
             "story":q["story"],"fact":{"text":q["fact"],"source":fid},"sources":[dict(zip(("id","title","url","license"),s)) for s in S],
             "image":{"file":q["id"],"alt":pic.get("alt") or q["pic"].split("|")[-1].strip()}|{k:pic[k] for k in("credit","license","url") if k in pic},"review":"draft"}
            json.dump(o,open(f"{R}/content/specimens/{w}/{q['id']}.json","w"),ensure_ascii=False,indent=2); open(f"{R}/content/specimens/{w}/{q['id']}.json","a").write("\n"); n+=1
            if o["specimen"]!=q["id"]: sp[q["id"]]=o["specimen"]
    print(n,"written"); print("\n".join(bad[:15]),len(bad)); print(sp)

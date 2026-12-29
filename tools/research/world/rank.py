import json,re,csv,collections
D=json.load(open("tables.json"))
def num(s):
    s=s.replace("−","-").replace("–","-").replace("\u00a0"," ")
    m=re.search(r"-?\d[\d,]*\.?\d*",s); 
    return float(m[0].replace(",","")) if m and m[0].strip("-,") else None
TERR="hong kong|macau|macao|greenland|puerto rico|new caledonia|french guiana|guadeloupe|martinique|reunion|réunion|mayotte|french polynesia|guam|northern mariana|american samoa|bermuda|cayman|gibraltar|aruba|curaçao|curacao|sint maarten|bonaire|caribbean netherlands|faroe|falkland|virgin islands|anguilla|montserrat|turks and caicos|jersey|guernsey|isle of man|saint martin|saint barth|saint pierre|wallis|cook islands|niue|tokelau|norfolk|christmas island|cocos|saint helena|ascension|tristan|pitcairn|svalbard|jan mayen|åland|akrotiri|british indian|diego garcia|netherlands antilles|abkhazia|south ossetia|transnistria|northern cyprus|somaliland|western sahara|french southern|collectivity|tahiti|scotland|england|wales|northern ireland|zanzibar|sahrawi"
def rows(p,i=0): return [r for r in D[p]["tables"][i]["rows"] if not (r[0] and any(re.match(r"^\W*(the )?("+TERR+")",c.lower()) for c in r[1:4]))]
def T(p,i,col,top=None,lo=None,hi=None,rev=False,skip=(),also=(),agg=max):
    v={}
    for j in (i if isinstance(i,(list,tuple)) else [i]):
        for r in rows(p,j):
            if r[0] and r[0] not in skip and col+1<len(r):
                n=num(r[col+1])
                if n is not None: v[r[0]]=n if r[0] not in v else (v[r[0]] if agg=="first" else agg(v[r[0]],n))
    return pick(v,top,lo,hi,rev)
def pick(v,top=None,lo=None,hi=None,rev=False):
    s=sorted(v.items(),key=lambda x:x[1],reverse=not rev)
    if lo is not None: s2=[x for x in s if x[1]>=lo]; near=[x for x in s if x[1]<lo][:3]
    elif hi is not None: s2=[x for x in s if x[1]<=hi]; near=[x for x in s if x[1]>hi][:3]
    else: s2=s[:top]; near=s[top:top+3]
    return s2,near
def C(p,i,col=None):
    c=collections.Counter()
    for j in (i if isinstance(i,(list,tuple)) else [i]): c.update(r[0] for r in rows(p,j) if r[0])
    return pick(c,top=99)
def M(p,i,col=None,rx=None):
    v={}
    for j in (i if isinstance(i,(list,tuple)) else [i]):
        for r in rows(p,j):
            if r[0] and (rx is None or re.search(rx,r[col+1])): v[r[0]]=1
    return pick(v,top=250)
import os,sys
os.environ["WHERELING_DATA"]=os.path.dirname(os.path.abspath(__file__))+"/../wd"; sys.path.insert(0,"/home/user/geopets/tools/research")
import lookup as L
ISO3={}
_e=list(csv.DictReader(open("energy.csv")))
for r in _e:
    if r["iso_code"] and r["country"] not in ISO3:
        c=L.country(r["country"]); 
        if c and r["country"] not in("Hong Kong","Macau","Greenland","Puerto Rico","Reunion","New Caledonia","French Guiana","Guadeloupe","Martinique","French Polynesia","Falkland Islands","Gibraltar","Bermuda","Cayman Islands","Aruba","Curacao","Faroe Islands","Guam","American Samoa"): ISO3[r["country"]]=c
def Oall(col,y): return {ISO3[r["country"]]:float(r[col]) for r in _e if r["country"] in ISO3 and r["year"]==str(y) and r[col]!=""}
O_=lambda c,y:Oall(c,y)
def O(col,top=None,lo=None,hi=None,rev=False,mn=0):
    v=Oall(col,2023); g=Oall("electricity_generation",2023)
    return pick({c:x for c,x in v.items() if g.get(c,0)>=mn},top,lo,hi,rev)
def show(d):
    for k,f in d.items():
        try:
            a,b=f() if callable(f) else f
            g=lambda n:("%d"%n if n==int(n) and abs(n)<1e4 else "%.3g"%n)
            ones=all(x[1]==1 for x in a)
            print(f"{k} ({len(a)}): "+" ".join(c+("" if ones else ":"+g(n)) for c,n in a[:70])+("  | "+" ".join(c+":"+g(n) for c,n in b) if b else ""))
        except Exception as e: print(k,"ERR",repr(e)[:90])

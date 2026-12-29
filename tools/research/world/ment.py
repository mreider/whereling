"""Which countries a page names, how often, and in what words."""
import re,sys
from bs4 import BeautifulSoup
from net import page
import rank as R
N=dict(R.L.NAME)
A="""AF Afghan|AL Albanian|DZ Algerian|AD Andorran|AO Angolan|AG Antiguan;Antigua|AR Argentin|AM Armenian|AU Australian|AT Austrian|AZ Azerbaijani;Azeri|BS Bahamian|BH Bahraini|BD Bangladeshi|BB Barbadian;Bajan|BY Belarusian|BE Belgian|BZ Belizean|BJ Beninese|BT Bhutanese|BO Bolivian|BA Bosnian;Bosnia|BW Botswanan|BR Brazilian|BN Bruneian|BG Bulgarian|BF Burkinab|BI Burundian|KH Cambodian;Khmer|CM Cameroonian|CA Canadian|CV Cape Verdean;Cabo Verde|CF Central African Rep|TD Chadian|CL Chilean|CN Chinese|CO Colombian|KM Comorian|CR Costa Rican|CI Ivorian;Côte d'Ivoire|HR Croatian|CU Cuban|CY Cypriot|CZ Czech|CD Congolese;Democratic Republic of the Congo;Democratic Republic of Congo;DRC;Zaire|DK Danish|DJ Djiboutian|DM Dominica\\b(?!n)|DO Dominican(?! Rep)|EC Ecuador|EG Egyptian|SV Salvadoran;Salvadorian|GQ Equatoguinean|ER Eritrean|EE Estonian|SZ Swazi|ET Ethiopian|FJ Fijian|FI Finnish|FR French|GA Gabonese|GM Gambian;The Gambia|GE Georgian|DE German\\b|GH Ghanaian|GR Greek|GD Grenadian|GT Guatemalan|GN Guinean|GW Bissau|GY Guyanese|HT Haitian|HN Honduran|HU Hungarian|IS Icelandic|IN Indian\\b(?! Ocean)|ID Indonesian;Java;Bali\\b|IR Iranian;Persian|IQ Iraqi|IE Irish|IL Israeli|IT Italian|JM Jamaican|JP Japanese|JO Jordanian|KZ Kazakh|KE Kenyan|KI Kiribati|XK Kosov|KW Kuwaiti|KG Kyrgyz|LA Lao\\b;Laotian|LV Latvian|LB Lebanese|LS Lesotho;Basotho|LR Liberian|LY Libyan|LI Liechtenstein|LT Lithuanian|LU Luxembourg|MG Malagasy|MW Malawian|MY Malaysian;Malay\\b|MV Maldivian|ML Malian|MT Maltese|MH Marshallese|MR Mauritanian|MU Mauritian|MX Mexican|FM Micronesian;Yap;Pohnpei|MD Moldovan|MC Monaco;Monegasque|MN Mongolian|ME Montenegrin|MA Moroccan|MZ Mozambican|MM Burmese;Burma|NA Namibian|NP Nepali;Nepalese|NL Dutch|NZ New Zealand|NI Nicaraguan|NE Nigerien|NG Nigerian|KP North Korean;Korean?\\b|MK Macedonia|NO Norwegian|OM Omani|PK Pakistani|PW Palauan|PS Palestin|PA Panamanian|PG Papua|PY Paraguayan|PE Peruvian|PH Filipino;Philippine|PL Polish|PT Portuguese|QA Qatari|CG Congo-Brazzaville;Congo Republic;Republic of Congo|RO Romanian|RU Russian|RW Rwandan|KN Kitts|LC St\\.? Lucia|VC Saint Vincent;St\\.? Vincent|WS Samoan|SM San Marin|ST São Tomé;Sao Tome|SA Saudi|SN Senegalese|RS Serbian|SC Seychell|SL Sierra Leonean|SG Singaporean|SK Slovak|SI Slovene;Slovenian|SB Solomon|SO Somali|ZA South African|KR South Korean;Korean?\\b|SS South Sudanese|ES Spanish|LK Sri Lankan|SD Sudanese|SR Surinam|SE Swedish|CH Swiss|SY Syrian|TW Taiwanese|TJ Tajik|TZ Tanzanian;Zanzibar|TH Thai\\b|TL Timor|TG Togolese|TO Tongan|TT Trinidad;Tobago|TN Tunisian|TR Turkish;Türkiye|TM Turkmen|TV Tuvalu|UG Ugandan|UA Ukrainian|AE Emirati;UAE;Dubai|GB British;England;Scotland;Scottish;Wales;Welsh;UK\\b;English(?! language)|US American\\b;U\\.S\\.;USA\\b|UY Uruguayan|UZ Uzbek|VU Vanuatu|VA Vatican|VE Venezuelan|VN Vietnamese|YE Yemen|ZM Zambian|ZW Zimbabwean"""
RX={}
for p in A.split("|"):
    c,w=p.split(" ",1); RX[c]=w.split(";")
def rx(c):
    n=N[c]; names=[re.escape(n)]+RX.get(c,[])
    if c=="NE": names=[r"Niger\b(?! (River|Delta|State|valley|basin))","Nigerien"]
    if c=="GN": names=[r"(?<!New )(?<!Equatorial )(?<!Papua )Guinea\b(?!-| Bissau| pig| fowl)","(?<!New )Guinean"]
    if c=="SD": names=[r"(?<!South )Sudan"]
    if c=="CG": names=["Republic of the Congo(?!.{0,3}Kinshasa)"]+RX[c]
    if c=="DM": names=[r"Dominica\b"]
    if c=="US": names=["United States",r"American\b","U\\.S\\.",r"USA\b"]
    return re.compile(r"(?<![A-Za-z])(?:"+"|".join(names)+")")
RXC={c:rx(c) for c in N}
_t={}
def text(p):
    if p not in _t:
        s=BeautifulSoup(page(p),"lxml"); b=s.select_one("#mw-content-text")
        for x in b.select("sup.reference,style,script,.navbox,.reflist,.references,.sidebar,.mw-references-wrap,.hatnote,.catlinks,.metadata,.refbegin,.portalbox,.sistersitebox,.toc"): x.decompose()
        for h in b.select("h2"):
            if h.get_text().strip().lower().startswith(("see also","references","external links","further reading","notes","bibliography","sources","citations")):
                q=h.parent if "mw-heading" in (h.parent.get("class") or []) else h
                for z in list(q.find_next_siblings()): 
                    if z.name in("div","h2") and (z.name=="h2" or z.select_one("h2")): break
                    z.decompose()
        _t[p]=re.sub(r"\s+"," ",b.get_text(" ")).replace("\u2212","-")
    return _t[p]
def counts(ps):
    out={}
    for p in ps:
        try:t=text(p)
        except Exception: continue
        if p.startswith("List of countries"): pass
        for c,r in RXC.items():
            n=len(r.findall(t))
            if n: out[c]=out.get(c,0)+n
    return out
def say(ps,c,w=70,k=1):
    o=[]
    for p in ps:
        t=text(p)
        for m in RXC[c].finditer(t):
            o.append(t[max(0,m.start()-w):m.end()+w])
            if len(o)>=k: return o
    return o
def box(p):
    s=BeautifulSoup(page(p),"lxml").select_one(".infobox")
    if not s: return ""
    o=[]
    for tr in s.select("tr"):
        th=tr.select_one("th"); td=tr.select_one("td")
        if th and td and re.search("origin|region|native|official|associated|culture|recogni",th.get_text(),re.I): o.append(re.sub(r"\s+"," ",th.get_text(" ")+"="+td.get_text(" ")).strip()[:330])
    return " / ".join(o)
if __name__=="__main__":
    for l in open(sys.argv[1]):
        if ":" not in l: continue
        k,ps=l.split(":",1); ps=[p.strip() for p in ps.split(";")]
        c=counts(ps); b=[]
        for p in ps:
            try:b.append(box(p))
            except Exception: pass
        print(f"{k} [{len(c)}] "+" ".join(f"{a}{n if n>1 else ''}" for a,n in sorted(c.items(),key=lambda x:-x[1])[:42])+("  || "+" ; ".join(x for x in b if x) if any(b) else ""))

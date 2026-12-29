from net import *
import sys
n=0;bad=[]
P=[]
for l in open("pages.txt"):
    pre,_,r=l.strip().partition("|"); P+=[(("List of countries by " if pre=="~" else "List of " if pre else "")+t) for t in r.split(";")]
P=list(dict.fromkeys(P))

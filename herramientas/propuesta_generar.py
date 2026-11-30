"""Genera el bloque de datos de propuesta.html a partir de los prospectos del panel.
Uso: python3 gen_prop.py prospects.json   (lista de {id, data} o ops de db_write)"""
import json,sys,re
src=json.load(open(sys.argv[1]))
COL={"hvac03":"#3b9be0","hvac05":"#f39033","hvac06":"#5a9be0","hvac07":"#6f9bd0","hvac13":"#4a63e0","hvac14":"#d4a84a","hvac15":"#2f9fd8","hvac19":"#e8c46a","hvac25":"#c9924a","hvac26":"#4fb8e6","hvac30":"#5b8de6","hvac32":"#4a8fff"}
CITY=[("-north-miami-beach","North Miami Beach"),("-north-miami","North Miami"),("-miami-gardens","Miami Gardens"),("-miami-beach","Miami Beach"),("-opa-locka","Opa-locka"),("-hialeah-gardens","Hialeah Gardens"),("-miami-lakes","Miami Lakes"),("-hialeah","Hialeah"),("-kendall","Kendall"),("-homestead","Homestead"),("-doral","Doral"),("-miami","Miami")]
def city(d):
    if str(d.get("notes","")).startswith("Tanda 2") and d.get("zone"): return d["zone"]
    u=d.get("yelpUrl","")
    for k,v in CITY:
        if k in u: return v
    return (d.get("city") or "Miami").split(",")[0]
out={}
for o in src:
    pid=o.get("id") or o["path"].split("/")[-1]; d=o["data"]
    out[pid]=[d["business"],city(d),d.get("reviews") or 0,d.get("rating"),d.get("phone",""),d.get("color") or COL.get(pid,""),d.get("address",""),d.get("zone","")]
js="const P="+json.dumps(out,ensure_ascii=False,separators=(",",":"))+";"
s=open("propuesta.html").read()
s,n=re.subn(r"const P=\{.*?\};\n",lambda m:js+"\n",s,count=1,flags=re.S)
assert n==1
open("propuesta.html","w").write(s)
print(len(out),"prospectos en la página")

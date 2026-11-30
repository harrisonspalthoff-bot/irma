#!/usr/bin/env python3
"""Public data acquisition only: no credentials, no Foundry writes.
Preserve all flags, raw source vintages and checksums; never coerce suppressed cells.
The QPC sheets are extracted verbatim for schema inspection, not silently converted
into local capacity priors.
"""
import csv, hashlib, io, json, re, sys, urllib.request, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET
from datetime import datetime, timezone

SOURCES = {
    "qpc-2026q2.xlsx": "https://www2.census.gov/programs-surveys/qpc/tables/2026/2026-qtr-table-final-q2.xlsx",
    "economic-census-2022-size.zip": "https://www2.census.gov/programs-surveys/economic-census/data/2022/sector00/EC2200SIZEEMPEST.zip",
    "economic-census-2022-manufacturing.zip": "https://www2.census.gov/programs-surveys/economic-census/data/2022/sector31/EC2231BASIC.zip",
}
NS = {"m":"http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
RNS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
NAICS = {"31-33","331","332","3327","332710","333","325","3256","339","3391","33911","3313","33131","311","336"}
def sha(data): return hashlib.sha256(data).hexdigest()
def col_index(ref):
    n=0
    for ch in re.match(r"[A-Z]+",ref).group(): n=n*26+ord(ch)-64
    return n-1
def workbook_sheets(data):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        shared=[]
        if "xl/sharedStrings.xml" in z.namelist():
            root=ET.fromstring(z.read("xl/sharedStrings.xml"))
            shared=["".join(t.text or "" for t in e.findall(".//m:t",NS)) for e in root.findall("m:si",NS)]
        workbook=ET.fromstring(z.read("xl/workbook.xml"))
        rels=ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        targets={r.get("Id"):r.get("Target") for r in rels}
        for sheet in workbook.findall("m:sheets/m:sheet",NS):
            target=targets[sheet.get(RNS)]
            path=target.lstrip("/") if target.startswith("/") else "xl/"+target
            root=ET.fromstring(z.read(path))
            rows=[]
            last_r=0
            for r in root.findall("m:sheetData/m:row",NS):
                rn=int(r.get("r",last_r+1))
                if rn>last_r+1: rows.extend([[] for _ in range(rn-last_r-1)])
                cells={}
                for c in r.findall("m:c",NS):
                    ref=c.get("r")
                    if not ref: continue
                    v=c.find("m:v",NS)
                    value=v.text if v is not None and v.text is not None else ""
                    if c.get("t")=="s" and value!="": value=shared[int(value)]
                    elif c.get("t")=="inlineStr": value="".join(x.text or "" for x in c.findall(".//m:t",NS))
                    cells[col_index(ref)]=value
                rows.append([cells.get(i,"") for i in range(max(cells,default=-1)+1)])
                last_r=rn
            yield sheet.get("name"),rows
def economic_rows(data):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        for name in z.namelist():
            if not name.lower().endswith((".csv",".dat")):continue
            raw=z.read(name)
            try: content=raw.decode("utf-8-sig")
            except UnicodeDecodeError: content=raw.decode("latin-1")
            reader=csv.DictReader(io.StringIO(content),delimiter="|" if name.lower().endswith(".dat") else ",")
            cols=reader.fieldnames or []
            naics=next((x for x in cols if x.upper() in ("NAICS2022","NAICS")),None)
            if not naics: continue
            found=[row for row in reader if str(row.get(naics,"")).strip() in NAICS and row.get("GEO_ID")=="0100000US" and row.get("TYPOP","00")=="00"]
            if found: yield name,cols,found
def main():
    out=Path(sys.argv[1] if len(sys.argv)>1 else "artifacts/census-source")
    out.mkdir(parents=True,exist_ok=True)
    manifest={"retrieved_utc":datetime.now(timezone.utc).isoformat(),"classification":"raw-public-source-extraction-not-model-parameters","sources":{}}
    errors=[]
    for filename,url in SOURCES.items():
        try:
            req=urllib.request.Request(url,headers={"User-Agent":"IRMA-public-research/1.0"})
            with urllib.request.urlopen(req,timeout=35) as r: data=r.read(30*1024*1024+1)
            if len(data)>30*1024*1024 or data[:2]!=b"PK": raise ValueError("unexpected source response")
            (out/filename).write_bytes(data)
            entry={"url":url,"sha256":sha(data),"bytes":len(data),"status":"downloaded","outputs":[]}
            manifest["sources"][filename]=entry
            if filename.endswith(".xlsx"):
                for i,(name,rows) in enumerate(workbook_sheets(data),1):
                    dest=out/f"qpc-sheet-{i:02d}.csv"
                    with dest.open("w",encoding="utf-8",newline="") as fp: csv.writer(fp).writerows(rows)
                    entry["outputs"].append({"file":dest.name,"sheet":name,"rows":len(rows),"sha256":sha(dest.read_bytes()),"preview":[row[:18] for row in rows[:18]]})
            else:
                for i,(name,cols,rows) in enumerate(economic_rows(data),1):
                    dest=out/f"{filename.removesuffix('.zip')}-selected-naics-{i:02d}.csv"
                    with dest.open("w",encoding="utf-8",newline="") as fp:
                        writer=csv.DictWriter(fp,fieldnames=cols,extrasaction="ignore");writer.writeheader();writer.writerows(rows)
                    entry["outputs"].append({"file":dest.name,"entry":name,"rows":len(rows),"sha256":sha(dest.read_bytes()),"columns":cols,"preview":rows[:2]})
            if not entry["outputs"]:raise ValueError("source retrieved but no applicable extract found")
            entry["status"]="extracted-for-review"
        except Exception as e:
            errors.append(filename+": "+str(e))
            manifest["sources"].setdefault(filename,{"url":url})["error"]=str(e)
    (out/"census-source-manifest.json").write_text(json.dumps(manifest,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    # Bounded log to permit inspecting source headers without downloading an artifact.
    print(json.dumps(manifest,ensure_ascii=False)[:26000])
    if errors: raise SystemExit("; ".join(errors))
if __name__=="__main__":main()

"""Add slide transitions and 'after previous' fade-in entrance animations.

Shapes named a<step>_<anything> appear in order of <step>; shapes that share
a step appear together. Works on the pptx written by build.js.
"""
import re, sys, zipfile, shutil, os

SRC = sys.argv[1]
DUR = 450  # ms per step

def timing(steps, kinds):
    ids = iter(range(3, 10_000))
    nid = lambda: next(ids)
    out, t = [], 0
    for _, spids in steps:
        effects = []
        for j, sp in enumerate(spids):
            node = 'afterEffect' if j == 0 else 'withEffect'
            effects.append(
                f'<p:par><p:cTn id="{nid()}" presetID="10" presetClass="entr" presetSubtype="0" fill="hold" grpId="0" nodeType="{node}">'
                f'<p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'
                f'<p:set><p:cBhvr><p:cTn id="{nid()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>'
                f'<p:tgtEl><p:spTgt spid="{sp}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr>'
                f'<p:to><p:strVal val="visible"/></p:to></p:set>'
                f'<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="{nid()}" dur="{DUR}"/>'
                f'<p:tgtEl><p:spTgt spid="{sp}"/></p:tgtEl></p:cBhvr></p:animEffect>'
                f'</p:childTnLst></p:cTn></p:par>')
        out.append(f'<p:par><p:cTn id="{nid()}" fill="hold"><p:stCondLst><p:cond delay="{t}"/></p:stCondLst><p:childTnLst>{"".join(effects)}</p:childTnLst></p:cTn></p:par>')
        t += DUR
    bld = ''.join(
        f'<p:bldP spid="{sp}" grpId="0" animBg="1"/>' if kinds[sp] == 'sp' else
        f'<p:bldGraphic spid="{sp}" grpId="0"><p:bldAsOne/></p:bldGraphic>' if kinds[sp] == 'graphicFrame' else ''
        for _, spids in steps for sp in spids)
    return (
        '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'
        '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>'
        f'<p:par><p:cTn id="{nid()}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst>'
        f'<p:childTnLst>{"".join(out)}</p:childTnLst></p:cTn></p:par>'
        '</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>'
        '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>'
        '</p:childTnLst></p:cTn></p:par></p:tnLst>'
        + (f'<p:bldLst>{bld}</p:bldLst>' if bld else '') + '</p:timing>')

tmp = SRC + '.tmp'
with zipfile.ZipFile(SRC) as zin, zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist():
        data = zin.read(item.filename)
        m = re.match(r'ppt/slides/slide(\d+)\.xml$', item.filename)
        if m:
            x = data.decode('utf8')
            kinds, steps = {}, {}
            for kind, body in re.findall(r'<p:(sp|pic|graphicFrame)>(.*?)</p:\1>', x, flags=re.S):
                nm = re.search(r'<p:cNvPr id="(\d+)" name="([^"]*)"', body)
                if not nm: continue
                sid, name = nm.group(1), nm.group(2)
                kinds[sid] = kind
                st = re.match(r'a(\d+)_', name)
                if st: steps.setdefault(int(st.group(1)), []).append(sid)
            dark = 'srgbClr val="3D2350"' in x.split('<p:spTree>')[0]
            trans = '<p:transition spd="med"><p:push dir="u"/></p:transition>' if dark else '<p:transition spd="med"><p:fade/></p:transition>'
            extra = trans + (timing(sorted(steps.items()), kinds) if steps else '')
            assert '</p:clrMapOvr>' in x, item.filename
            x = x.replace('</p:clrMapOvr>', '</p:clrMapOvr>' + extra, 1)
            data = x.encode('utf8')
            print(item.filename, 'steps:', len(steps), 'shapes:', sum(len(v) for v in steps.values()))
        zout.writestr(item, data)
shutil.move(tmp, SRC)

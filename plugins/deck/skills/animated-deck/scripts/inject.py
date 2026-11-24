#!/usr/bin/env python3
"""Вшивает анимации PowerPoint (p:timing) и переходы в raw.pptx по anim.json."""
import json, re, sys, zipfile, shutil, os

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, 'build', 'raw.pptx')
ANIM = os.path.join(HERE, 'build', 'anim.json')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'build', 'presentation.pptx')

anim = json.load(open(ANIM))


class Ids:
    def __init__(self):
        self.n = 4  # 1 root, 2 mainSeq, 3 click par, 4 inner par

    def __call__(self):
        self.n += 1
        return self.n


def tgt(spid):
    return f'<p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl>'


def set_vis(ids, spid, val, delay=0):
    return (f'<p:set><p:cBhvr><p:cTn id="{ids()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="{delay}"/></p:stCondLst></p:cTn>'
            f'{tgt(spid)}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr>'
            f'<p:to><p:strVal val="{val}"/></p:to></p:set>')


def wrap(ids, spid, preset, cls, sub, t, body, grp):
    g = ' grpId="0"' if grp else ''
    return (f'<p:par><p:cTn id="{ids()}" presetID="{preset}" presetClass="{cls}" presetSubtype="{sub}" fill="hold"{g} nodeType="withEffect">'
            f'<p:stCondLst><p:cond delay="{int(t)}"/></p:stCondLst><p:childTnLst>{body}</p:childTnLst></p:cTn></p:par>')


def build_effect(ids, e, spid, grp):
    t, d = e['t'], max(int(e['dur']), 1)
    ty = e['type']
    if ty == 'fade':
        body = set_vis(ids, spid, 'visible') + (
            f'<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="{ids()}" dur="{d}"/>{tgt(spid)}</p:cBhvr></p:animEffect>')
        return wrap(ids, spid, 10, 'entr', 0, t, body, grp)
    if ty == 'float':
        body = set_vis(ids, spid, 'visible') + (
            f'<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="{ids()}" dur="{d}"/>{tgt(spid)}</p:cBhvr></p:animEffect>'
            f'<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base"><p:cTn id="{ids()}" dur="{d}" fill="hold" decel="100000"/>{tgt(spid)}'
            f'<p:attrNameLst><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst>'
            f'<p:tav tm="0"><p:val><p:strVal val="#ppt_y+0.035"/></p:val></p:tav>'
            f'<p:tav tm="100000"><p:val><p:strVal val="#ppt_y"/></p:val></p:tav></p:tavLst></p:anim>')
        return wrap(ids, spid, 42, 'entr', 0, t, body, grp)
    if ty == 'wipe':
        direction = e.get('dir', 'left')
        sub = {'left': 8, 'up': 1}[direction]
        body = set_vis(ids, spid, 'visible') + (
            f'<p:animEffect transition="in" filter="wipe({direction})"><p:cBhvr><p:cTn id="{ids()}" dur="{d}"/>{tgt(spid)}</p:cBhvr></p:animEffect>')
        return wrap(ids, spid, 22, 'entr', sub, t, body, grp)
    if ty == 'fadeout':
        body = (f'<p:animEffect transition="out" filter="fade"><p:cBhvr><p:cTn id="{ids()}" dur="{d}"/>{tgt(spid)}</p:cBhvr></p:animEffect>'
                + set_vis(ids, spid, 'hidden', d - 1))
        return wrap(ids, spid, 10, 'exit', 0, t, body, grp)
    if ty == 'motion':
        acc = f' accel="{e.get("accel", 0)}" decel="{e.get("decel", 0)}"' if e.get('accel') or e.get('decel') else ''
        body = (f'<p:animMotion origin="layout" path="{e["path"]}" pathEditMode="relative" rAng="0" ptsTypes="">'
                f'<p:cBhvr><p:cTn id="{ids()}" dur="{d}" fill="hold"{acc}/>{tgt(spid)}'
                f'<p:attrNameLst><p:attrName>ppt_x</p:attrName><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr></p:animMotion>')
        return wrap(ids, spid, 0, 'path', 0, t, body, grp)
    if ty == 'rot':
        body = (f'<p:animRot by="{e["by"]}"><p:cBhvr><p:cTn id="{ids()}" dur="{d}" fill="hold" accel="40000" decel="40000"/>{tgt(spid)}'
                f'<p:attrNameLst><p:attrName>r</p:attrName></p:attrNameLst></p:cBhvr></p:animRot>')
        return wrap(ids, spid, 8, 'emph', 0, t, body, grp)
    raise ValueError(ty)


def shape_index(xml):
    """name -> (id, kind) где kind: 'sp-box' | 'sp' | 'pic'."""
    res = {}
    for m in re.finditer(r'<p:cNvPr id="(\d+)" name="([^"]*)"', xml):
        i, name = m.group(1), m.group(2)
        before = xml[:m.start()]
        k = max(before.rfind('<p:sp>'), before.rfind('<p:pic>'), before.rfind('<p:cxnSp>'))
        tag = xml[k:k + 9]
        if tag.startswith('<p:pic>'):
            kind = 'pic'
        else:
            seg = xml[m.start(): m.start() + 400]
            kind = 'sp-box' if 'txBox="1"' in seg else 'sp'
        res[name] = (i, kind)
    return res


def process(xml, effects):
    idx = shape_index(xml)
    ids = Ids()
    pars, bld = [], {}
    missing = set()
    for e in effects:
        if e['name'] not in idx:
            missing.add(e['name']); continue
        spid, kind = idx[e['name']]
        grp = kind != 'pic'
        if grp:
            bld[spid] = kind
        pars.append(build_effect(ids, e, spid, grp))
    bl = ''.join(f'<p:bldP spid="{s}" grpId="0"' + (' animBg="1"' if k == 'sp' else '') + '/>' for s, k in bld.items())
    timing = ('<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'
              '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>'
              '<p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>'
              '<p:par><p:cTn id="4" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'
              + ''.join(pars) +
              '</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>'
              '</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>'
              '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>'
              '</p:childTnLst></p:cTn></p:par></p:tnLst>'
              + (f'<p:bldLst>{bl}</p:bldLst>' if bl else '') + '</p:timing>')
    transition = '<p:transition spd="med"><p:push dir="l"/></p:transition>'
    assert '</p:clrMapOvr>' in xml, 'нет clrMapOvr'
    xml = xml.replace('</p:clrMapOvr>', '</p:clrMapOvr>' + transition + timing, 1)
    return xml, missing


def main():
    zin = zipfile.ZipFile(RAW)
    tmp = OUT + '.tmp'
    zout = zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED)
    allmiss = {}
    for item in zin.infolist():
        if item.filename.endswith('/'):
            continue
        data = zin.read(item.filename)
        m = re.fullmatch(r'ppt/slides/slide(\d+)\.xml', item.filename)
        if m:
            n = int(m.group(1)) - 1
            xml, miss = process(data.decode('utf8'), anim[str(n)])
            if miss:
                allmiss[n + 1] = sorted(miss)
            data = xml.encode('utf8')
        zout.writestr(item, data)
    zout.close()
    shutil.move(tmp, OUT)
    print('written', OUT)
    if allmiss:
        print('МИНУС: эффекты на отсутствующие объекты:', allmiss)


main()

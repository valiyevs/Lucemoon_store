import json,re,unicodedata
P=json.load(open('/tmp/prods.json'))
BR={'Bosch':'#1f5fa8','Makita':'#0a9aa8','DeWalt':'#f5b800','Ingco':'#f08a00','Fluke':'#f6c400','UNI-T':'#d8262f'}
ACC={'ABB':'#d9232e','Schneider Electric':'#3dcd58','Hager':'#f39200','IEK':'#e5322d','EKF':'#00843d'}
def slug(t):
  t=t.lower().replace('ə','e').replace('ı','i').replace('ö','o').replace('ü','u').replace('ş','s').replace('ç','c').replace('ğ','g').replace('×','x').replace('²','2')
  t=unicodedata.normalize('NFKD',t).encode('ascii','ignore').decode()
  return re.sub(r'[^a-z0-9]+','-',t).strip('-')
jobs=[]
for p in P:
  t=p['title']; b=p['brand_name']; j={'key':slug(t),'title':t}
  m=re.search(r'(\d)×([\d.]+)',t)
  if t.startswith('Kabel ') and 'kanalı' not in t:
    cores=int(m.group(1)); sq=float(m.group(2)); dia=0.9+0.12*sq**0.5*cores/3*1.5
    sheath={'VVG':'#1c1d21','NYM':'#c9cbcf','PVS':'#f1f1ef','ShVVP':'#f3f3f1','AVVG':'#1c1d21'}
    k=next(x for x in sheath if x in t)
    j.update(model='cable',sheath=sheath[k],dark=sheath[k]=='#1c1d21',cores=cores,dia=round(min(dia,2.2),2),flat='ShVVP' in t,alu='AVVG' in t)
  elif 'Avtomat açar' in t or 'Diferensial' in t or 'UZO' in t:
    pm=re.search(r'(\d)P',t); poles=int(pm.group(1)) if pm else 1; lab=re.search(r'\b([BCD]\d+)\b',t)
    rcd='Diferensial' in t or 'UZO' in t
    j.update(model='breaker',poles=poles,label=lab.group(1) if lab else '40A',rcd=rcd,accent=ACC.get(b,'#d9232e'),handle={'Schneider Electric':'#3c3f47','Hager':'#5d6068','EKF':'#2a2b30'}.get(b,'#2a2b30'),sub=re.search(r'([\d.]+) kA',t).group(1)+'000' if 'kA' in t else '30mA')
    if rcd: j['label']=lab.group(1) if lab else '40A'
  elif 'Paylayıcı' in t: j.update(model='panel',metal='ShRN' in t)
  elif t.startswith('Rozetka'):
    col='#16171a' if 'qara' in t else '#4a4b50' if 'antrasit' in t else '#efe6d4' if 'bej' in t else '#f6f6f4'
    j.update(model='socket',color=col,gang=2 if '2 yerli' in t else 1,ip='IP44' in t,square='Viko' in t or 'Valena' in t)
  elif t.startswith('Açar'):
    col='#16171a' if 'qara' in t else '#f6f6f4'
    j.update(model='switchP',color=col,keys=2 if '2 yerli' in t else 1,square='Viko' in t)
  elif t.startswith('Uzadıcı'): j.update(model='strip')
  elif 'LED lampa' in t:
    k=int(re.search(r'(\d{4})K',t).group(1)); j.update(model='bulb',k=k,shape='gu10' if 'GU10' in t else 'candle' if 'E14' in t else 'a60')
  elif 'LED panel' in t: j.update(model='ledPanel',k=int(re.search(r'(\d{4})K',t).group(1)))
  elif 'projektor' in t: j.update(model='flood',k=int(re.search(r'(\d{4})K',t).group(1)),big='100 W' in t)
  elif 'LED lent' in t: j.update(model='ledStrip',k=3000)
  elif any(t.startswith(x) for x in ['Drel','Perforator','Şurupovert','Bolqarka']):
    kind='grinder' if 'Bolqarka' in t else 'perf' if 'Perforator' in t else 'cordless' if 'Şurupovert' in t else 'drill'
    j.update(model='tool',kind=kind,color=BR[b])
  elif t.startswith('Multimetr'): j.update(model='meter',color=BR[b],read='230.4',unit='V')
  elif 'Kleşşi' in t: j.update(model='meter',kind='clamp',color=BR[b],read='12.48')
  elif 'İzolyasiya testeri' in t: j.update(model='meter',kind='insul',color=BR[b],read='550',unit='MΩ')
  elif 'indikator' in t: j.update(model='meter',kind='tester',color=BR[b])
  elif 'İnvertor' in t: j.update(model='inverter',hybrid='Deye' in t)
  elif 'Akkumulyator' in t: j.update(model='battery',stack='Huawei' in t)
  elif 'Günəş' in t: j.update(model='solarPanel',poly='P330' in t)
  elif 'Stabilizator' in t: j.update(model='stabilizer')
  elif 'Qofrə' in t: j.update(model='pipe',color='#8e9299',dia=1.6 if '16' in t else 2.0)
  elif 'Kabel kanalı' in t: j.update(model='channel')
  elif 'Montaj qutusu' in t: j.update(model='jbox',color='#2f6fd6')
  elif 'Klemma' in t: j.update(model='clamp')
  elif 'lenti' in t: j.update(model='tape')
  else: print('UNMAPPED',t); continue
  jobs.append(j)
json.dump(jobs,open('/tmp/r3d/jobs.json','w'),ensure_ascii=False,indent=0)
print(len(jobs))

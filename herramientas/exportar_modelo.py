# Vuelve a exportar el modelo de Blender a web/src/modelo.glb. No modifica ni guarda el .blend.
# Uso, desde la carpeta web:  pnpm modelo
import bpy,re,os
AQUI=os.path.dirname(os.path.abspath(__file__));SALIDA=os.path.join(os.path.dirname(AQUI),'src','modelo.glb')
sc=bpy.data.scenes['IA FACTORY 3D'];bpy.context.window.scene=sc;vl=sc.view_layers[0];vl.update()
SALA={'C1':'POWER ROOM C 1','D1':'POWER ROOM D 1','BD':'BATTERY ROOM D','IT':'IT ROOM D','PA':'CORRIDOR 1'}
colde={o.name:k.name for k in bpy.data.collections if k.get('ia_factory') and not k.children for o in k.objects}
# cobre: cada ruta se llama "COBRE <equipo> a SW-xx:<puertos>"
CO={o.name:re.match(r'COBRE (.+) a (SW-[\w-]+):([\d-]+)$',o.name).groups() for o in sc.objects if o.name.startswith('COBRE ')}
CABLES={n:o.get('cables') for n in CO for o in [sc.objects[n]]}
def equipo(e):return e+' (sur)' if e.startswith('TTA-DRY') else {'GATEWAY MODBUS':'GATEWAY MODBUS (PROVISIONAL)','BMS NVIDIA':'SERVIDOR BMS NVIDIA'}.get(e,e)
PUERTOS={}
for e,s,p in CO.values():PUERTOS.setdefault(equipo(e),[]).append((s,p.replace('-',' a ')))
def red(L):return ' y '.join(f"{s}, puerto{'s' if ' a ' in p else ''} {p}" for s,p in sorted(L))
def sala(o):
  if o.get('sala'):return o['sala']
  if o['ia_factory']!='CU':return SALA[o['ia_factory']]
  n=CO[o.name][0] if o.name in CO else o.name
  for a,b in((('TPSG','TD-D'),'C1'),(('BAT-','CRAC-BAT','CHILLER','A CHILLERS'),'BD'),(('CDU','CRAC-IT','BMS','SERVIDOR'),'IT')):
    if n.startswith(a):return SALA[b]
  return SALA['D1']
def capa(n,c):
  c=c.upper();n=n.upper()
  if n.startswith(('COBRE','PUERTO SW-','A CHILLERS')):return 'cobre'
  if n.startswith('GATEWAY'):return 'red'
  if 'FIBRA' in n:return 'fibra'
  if 'CANALETA' in n or 'CANALETA' in c:return 'canaleta'
  if 'COMUNIC' in n:return 'caja'
  for a,b in(('PISO','piso'),('MURO','muro'),('COLUMNA','muro'),('PUERTA','puerta'),('TABLEROS','tablero'),('GABINETES DE RED','red'),('SWITCHES','red'),('UPS','ups'),('CRAC','clima'),('CDU','clima'),('BATERIAS','bateria'),('NVIDIA','rack'),('TTA','caja')):
    if a in c:return b
  return 'rotulo'
RACKS={'MINIRACK ESTE':('SW-D1-A','SW-BI-A'),'MINIRACK OESTE':('SW-D1-B','SW-BI-B')}
def rotula(n,c):
  if c=='canaleta':
    return ('CANALETA NUEVA','Tipo escalerilla, de 0,30 × 0,10 m'+('; une los dos miniracks' if 'entre miniracks' in n else '')) if 'NUEVA' in n else ('CANALETA EXISTENTE','De 0,16 m de ancho')
  if c=='fibra':return re.sub(r' \(tramo.*\)| a canaleta existente','',n),'Enlace de reserva' if 'RESERVA' in n else ('Enlace de respaldo' if 'RESPALDO' in n else ('Enlace principal' if 'PRINCIPAL' in n else 'Anillo activo'))
  if n in CO:return f'Cobre de {CO[n][0]}','Recorrido exterior por confirmar' if n.startswith('COBRE CHILLER') else 'Cable de red'
  if n=='A CHILLERS':return 'Cobre a los chillers','Recorrido exterior por confirmar'
  if n.startswith('GATEWAY'):return 'GATEWAY MODBUS','Modbus RTU a TCP, sitio provisional'
  if n.startswith('SERVIDOR'):return 'BMS NVIDIA','En el primer rack NVIDIA'
  if n=='CTRL CLIMA':return n,'Caja en pared'
  if n.startswith('CAJA SIN NOMBRE'):return 'Caja sin nombre','En el plano no tiene nombre'
  if n.startswith('COMUNIC'):return 'COMUNIC.','El plano no indica qué es; se dibujó como tapa de piso'
  if n.startswith('TTA-DRY') or n=='TTA-CHI':return n,'Caja en pared'
  m=re.match(r'(BAT-\S+) (\d)$',n)
  if m:return m[1],f'Gabinete {m[2]} de '+('5' if 'BAT-IT' in n else '2')
  if n in('CDU-D1','CDU-D2'):return n,'En HVAC-101 es '+('CDU-02' if n=='CDU-D1' else 'CDU-01')
  if n.startswith('CRAC-D-PR'):return n,'45 kW'
  if n.startswith('CRAC'):return n,'60 kW'
  for r,(a,b) in RACKS.items():
    if n==r:return n,f'Minirack aéreo con {a} y {b}'
    if n in(a,b):return n,f'En el {r.lower()}, junto a {b if n==a else a}'
  if n.startswith(('SW1','SW2')):return n,'Gabinete de red'
  return n,''
for o in [o for o in sc.objects if o.type in('LIGHT','CAMERA') or 'AVISO' in o.name or 'NOMBRE SALA' in o.name or o.name=='PA NOMBRE' or not o.get('ia_factory')]:bpy.data.objects.remove(o,do_unlink=True)
# la web es pública: no lleva los modelos de los firewalls
for o in list(sc.objects):
  n=re.sub(r'\b[A-Z]{3}\d{3}[A-Z]\b','FIREWALL',o.name)
  if n!=o.name:colde[n]=colde.get(o.name,'');o.name=n;o.data.name=n
# frio: los rotulos van en un solo objeto, que no se puede seleccionar; los equipos repetidos comparten malla
FRIO={o.name:{k:o[k] for k in('titulo','detalle','ancho','fondo','alto','base','dato') if k in o} for o in sc.objects if o['ia_factory']=='HV'}
# ductos de barras: cada linea es un elemento; los rotulos van juntos y no se pueden seleccionar
def ducto(o):
  z=[(o.matrix_world@v.co).z for v in o.data.vertices];d=dict(nombre=o.name,capa='ducto',alturas=f'de {min(z):.2f} a {max(z):.2f} m, según el plano de ductos'.replace('.',','))
  if o.name.startswith('CAJA'):
    l=re.search(r'L\w+$',o['linea'])[0];return dict(d,sala=SALA['IT'],titulo='CAJA DE 400\xa0A',detalle=f'Sobre los racks NVIDIA, en el ducto {l} de 1600\xa0A')
  c,a,l=re.match(r'DUCTO (AC|DC) (\d+)A (\w+):',o.name).groups();x=o['recorrido'];q=[s for t,s in(('TD-D|TPSG','C1'),('TTA|TDP|UPS|TD-ME','D1'),('BAT-','BD'),('NVIDIA','IT')) if re.search(t,x)]
  return dict(d,sala=' y '.join(SALA[i] for i in q),titulo=f'DUCTO DE BARRAS {l}, {a}\xa0A',detalle=x[0].upper()+x[1:] if x.startswith('bajantes') else 'De '+x,corriente='Continua (DC)' if c=='DC' else 'Alterna (AC)',seccion=re.search(r'([\d,]+ x [\d,]+) cm',colde[o.name])[1].replace(' x ',' × ')+' cm')
DUCTOS={o.name:ducto(o) for o in sc.objects if o['ia_factory']=='BW' and o.type=='MESH'}
base=sc.objects.get('COMUNIC. marco')
# la etiqueta de puerto va unida a su cable
for n,(e,s,p) in CO.items():
  t=sc.objects.get(f'PUERTO {s}:{p}')
  if t:t.parent=sc.objects[n];t.matrix_parent_inverse=sc.objects[n].matrix_world.inverted()
for o in sc.objects:
  o.hide_set(False)
  if base and o.name.startswith('COMUNIC.') and o!=base:o.parent=base;o.matrix_parent_inverse=base.matrix_world.inverted()
  if o.type=='FONT':o.data.extrude=0;o.data.resolution_u=2;o.data.fill_mode='FRONT'
  if o.type=='CURVE':o.data.bevel_resolution=1
inf={}
def rotulos(parte,nombre,capa):
  L=[o for o in sc.objects if o['ia_factory']==parte and o.type=='FONT']
  if L:elige(L);bpy.ops.object.convert(target='MESH');bpy.ops.object.join();o=vl.objects.active;o.name=nombre;inf[o.name]=dict(sala='',capa=capa,nombre=o.name,titulo='',mudo=True)
def elige(L):
  for o in sc.objects:o.select_set(False)
  for o in L:o.select_set(True)
  vl.objects.active=L[0]
rotulos('HV','ROTULOS FRIO','frio');rotulos('BW','ROTULOS DUCTOS','ducto')
for o in [o for o in sc.objects if o.parent is None and o.name not in inf]:
  if o.name in DUCTOS:inf[o.name]=DUCTOS[o.name];continue
  if o['ia_factory']=='HV':inf[o.name]=dict(FRIO[o.name],sala=sala(o),capa='piso' if o.name.startswith('PISO') else 'frio',nombre=o.name);continue
  c=capa(o.name,colde.get(o.name,''));t,x=rotula(o.name,c);d=dict(sala=sala(o),capa=c,nombre=o.name,titulo=t,detalle=x)
  if o.name in CO:d.update(puertos=red([(CO[o.name][1],CO[o.name][2].replace('-',' a '))]),cables=CABLES[o.name])
  elif o.name in PUERTOS:d['puertos']=red(PUERTOS[o.name])
  if o.type=='MESH' and c in('tablero','red','ups','clima','bateria','rack','caja') and not o.name.startswith(('COMUNIC','SW-')):
    V=[v.co for v in o.data.vertices];k=colde.get(o.name,'');h=re.search(r'\(alto ([\d,]+) m',k);d.update(ancho=round(max(v.x for v in V)-max(0,min(v.x for v in V)),2),fondo=round(max(v.y for v in V),2),alto=float(h[1].replace(',','.')) if h else round(max(v.z for v in V),2),base=round(o.location.z,2),dato='manual' if 'dato del manual' in k else ('PDF de tableros' if 'dato del PDF' in k else ''));br={}
    for h in o.children_recursive:
      m=re.search(r'BREAKER (\S+)',h.name)
      if m:br[m[1]]=br.get(m[1],0)+1
    if br:d['breakers']=', '.join(f'{n} × {k}' for k,n in sorted(br.items(),key=lambda x:-int(re.sub(r'\D','',x[0].replace('3P-','')) or 0)))
  inf[o.name]=d
elige([o for o in sc.objects if o.type in('FONT','CURVE')]);bpy.ops.object.convert(target='MESH')
for n in inf:
  r=sc.objects[n];H=[r]+list(r.children_recursive)
  if len(H)>1:elige(H);bpy.ops.object.join()
for n,d in inf.items():
  o=sc.objects[n]
  for k in list(o.keys()):del o[k]
  for k,v in d.items():o[k]=v
for s in [s for s in bpy.data.scenes if s!=sc]:bpy.data.scenes.remove(s)
bpy.ops.export_scene.gltf(filepath=SALIDA,export_format='GLB',use_active_scene=True,export_extras=True,export_apply=True,export_yup=True,export_texcoords=False,export_animations=False,export_skins=False,export_morph=False,export_cameras=False,export_lights=False,export_draco_mesh_compression_enable=True,export_draco_mesh_compression_level=6)
print('LISTO',SALIDA,round(os.path.getsize(SALIDA)/1e6,2),'MB,',len(inf),'elementos')

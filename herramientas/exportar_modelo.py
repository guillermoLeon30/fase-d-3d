# Vuelve a exportar el modelo de Blender a web/src/modelo.glb. No modifica ni guarda el .blend.
# Uso, desde la carpeta web:  pnpm modelo
import bpy,re,os
AQUI=os.path.dirname(os.path.abspath(__file__));SALIDA=os.path.join(os.path.dirname(AQUI),'src','modelo.glb')
sc=bpy.data.scenes['IA FACTORY 3D'];bpy.context.window.scene=sc;vl=sc.view_layers[0];vl.update()
SALA={'C1':'POWER ROOM C 1','D1':'POWER ROOM D 1','BD':'BATTERY ROOM D','IT':'IT ROOM D','PA':'CORRIDOR 1'}
colde={o.name:k.name for k in bpy.data.collections if k.get('ia_factory') and not k.children for o in k.objects}
def capa(n,c):
  c=c.upper();n=n.upper()
  if 'FIBRA' in n:return 'fibra'
  if 'CANALETA' in n or 'CANALETA' in c:return 'canaleta'
  if 'COMUNIC' in n:return 'caja'
  for a,b in(('PISO','piso'),('MURO','muro'),('COLUMNA','muro'),('PUERTA','puerta'),('TABLEROS','tablero'),('GABINETES DE RED','red'),('SWITCHES','red'),('UPS','ups'),('CRAC','clima'),('CDU','clima'),('BATERIAS','bateria'),('NVIDIA','rack'),('TTA','caja')):
    if a in c:return b
  return 'rotulo'
def rotula(n,c):
  if c=='canaleta':
    if re.match(r'(D1|BD) CANALETA',n):return 'CANALETA PROPUESTA','Tipo escalerilla, de 0,20 m de ancho'
    return ('CANALETA NUEVA' if 'NUEVA' in n else 'CANALETA EXISTENTE'),'De 0,16 m de ancho'
  if c=='fibra':return re.sub(r' \(tramo.*\)| a canaleta existente','',n),'Enlace de reserva' if 'RESERVA' in n else ('Enlace de respaldo' if 'RESPALDO' in n else ('Enlace principal' if 'PRINCIPAL' in n else 'Anillo activo'))
  if n.startswith('CAJA SIN NOMBRE'):return 'Caja sin nombre','En el plano no tiene nombre'
  if n.startswith('COMUNIC'):return 'COMUNIC.','El plano no indica qué es; se dibujó como tapa de piso'
  if n.startswith('TTA-DRY') or n=='TTA-CHI':return n,'Caja en pared'
  m=re.match(r'(BAT-\S+) (\d)$',n)
  if m:return m[1],f'Gabinete {m[2]} de '+('5' if 'BAT-IT' in n else '2')
  if n.startswith('CRAC-D-PR'):return n,'45 kW'
  if n.startswith('CRAC'):return n,'60 kW'
  if n.startswith(('SW-','SW1','SW2')):return n,'Rack de pared' if n.startswith('SW-') else 'Gabinete de red'
  return n,''
for o in [o for o in sc.objects if o.type in('LIGHT','CAMERA') or 'AVISO' in o.name or 'NOMBRE SALA' in o.name or o.name=='PA NOMBRE' or not o.get('ia_factory')]:bpy.data.objects.remove(o,do_unlink=True)
# la web es pública: no lleva los modelos de los firewalls
for o in list(sc.objects):
  n=re.sub(r'\b[A-Z]{3}\d{3}[A-Z]\b','FIREWALL',o.name)
  if n!=o.name:colde[n]=colde.get(o.name,'');o.name=n;o.data.name=n
base=sc.objects.get('COMUNIC. marco')
for o in sc.objects:
  o.hide_set(False)
  if base and o.name.startswith('COMUNIC.') and o!=base:o.parent=base;o.matrix_parent_inverse=base.matrix_world.inverted()
  if o.type=='FONT':o.data.extrude=0;o.data.resolution_u=2;o.data.fill_mode='FRONT'
  if o.type=='CURVE':o.data.bevel_resolution=1
inf={}
for o in [o for o in sc.objects if o.parent is None]:
  c=capa(o.name,colde.get(o.name,''));t,x=rotula(o.name,c);d=dict(sala=SALA[o['ia_factory']],capa=c,nombre=o.name,titulo=t,detalle=x)
  if o.type=='MESH' and c in('tablero','red','ups','clima','bateria','rack','caja') and not o.name.startswith('COMUNIC'):
    V=[v.co for v in o.data.vertices];d.update(ancho=round(max(v.x for v in V),2),fondo=round(max(v.y for v in V),2),alto=round(max(v.z for v in V),2),base=round(o.location.z,2),dato=int(c=='tablero'));br={}
    for h in o.children_recursive:
      m=re.search(r'BREAKER (\S+)',h.name)
      if m:br[m[1]]=br.get(m[1],0)+1
    if br:d['breakers']=', '.join(f'{n} × {k}' for k,n in sorted(br.items(),key=lambda x:-int(re.sub(r'\D','',x[0].replace('3P-','')) or 0)))
  inf[o.name]=d
def elige(L):
  for o in sc.objects:o.select_set(False)
  for o in L:o.select_set(True)
  vl.objects.active=L[0]
elige([o for o in sc.objects if o.type in('FONT','CURVE')]);bpy.ops.object.convert(target='MESH')
for n in inf:
  r=sc.objects[n];H=[r]+list(r.children_recursive)
  if len(H)>1:elige(H);bpy.ops.object.join()
for n,d in inf.items():
  o=sc.objects[n]
  for k in list(o.keys()):del o[k]
  for k,v in d.items():o[k]=v
for s in [s for s in bpy.data.scenes if s!=sc]:bpy.data.scenes.remove(s)
bpy.ops.export_scene.gltf(filepath=SALIDA,export_format='GLB',use_active_scene=True,export_extras=True,export_apply=True,export_yup=True,export_texcoords=False,export_animations=False,export_skins=False,export_morph=False,export_cameras=False,export_lights=False)
print('LISTO',SALIDA,round(os.path.getsize(SALIDA)/1e6,2),'MB,',len(inf),'elementos')

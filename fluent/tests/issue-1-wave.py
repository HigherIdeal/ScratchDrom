from pathlib import Path
import os
from playwright.sync_api import sync_playwright
import json
import base64,io,zipfile
import xml.etree.ElementTree as ET
root=Path(__file__).resolve().parents[2]
chromium=os.environ.get('CHROMIUM')
fixture={
  'name':'Renderer issue #1 regression',
  'cycles':5,
  'lanes':[
    {'id':'clock','name':'CK','diffOrder':'ct','differentialNames':['CK_t','CK_c'],'blocks':[
      dict(id='high',kind='clock',differential=True,diffMode='high',start=0,len=1),
      dict(id='clock',kind='clock',differential=True,diffMode='clock',start=1,len=2,freq=1,clockShape='slew',slew=15),
      dict(id='mesh',kind='clock',differential=True,diffMode='mesh',start=3,len=1),
      dict(id='low',kind='clock',differential=True,diffMode='low',start=4,len=1),
    ]},
    {'id':'reset','name':'RESET_n','blocks':[
      dict(id='idle',kind='signal',start=0,len=1,value='0'),
      dict(id='reset',kind='signal',start=1,len=1,value='1',slew=20),
      dict(id='done',kind='signal',start=2,len=3,value='0',slew=30),
    ]},
    {'id':'dq','name':'DQ','blocks':[
      dict(id='x',kind='special',start=0,len=1,value='x'),
      dict(id='bus',kind='bus',start=1,len=2,value='R/C',color=4,eye=True,subEye=dict(start=.20,end=.80,label='tB5')),
      dict(id='z',kind='special',start=3,len=2,value='z'),
    ]}
  ],
  'arrows':[]
}
with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=chromium, args=['--no-sandbox'])
  page=browser.new_page()
  page.set_content('<div id="sample"></div><div id="tagged"></div>')
  for path in ('node_modules/wavedrom/skins/default.js','node_modules/wavedrom/wavedrom.min.js','fluent/annotations.js','fluent/visio.js'):
    page.add_script_tag(content=(root/path).read_text(encoding='utf-8'))
  page.add_script_tag(content=(root/'fluent/timing.js').read_text(encoding='utf-8'))
  res=page.evaluate("""state=>{
    const svg=ScratchTiming.render(document.querySelector('#sample'),state);
    const tagged=ScratchTiming.render(document.querySelector('#tagged'),state,true);
    return {
      order:[...svg.querySelectorAll('[data-diff-label]')].map(n=>n.dataset.diffLabel+':'+n.textContent),
      modes:[...svg.querySelectorAll('[data-diff-mode]')].map(n=>n.dataset.diffMode),
      eye:svg.querySelector('[data-bus-eye]').getAttribute('d'),
      sub:svg.querySelector('[data-sub-eye] text').textContent,
      slope:[...svg.querySelectorAll('[data-signal-slew]')].map(n=>n.getAttribute('d')),
      visio:tagged.querySelector('[data-item="bus"] [data-visio-group="Sub-eye"] text').textContent,
      wavejson:ScratchTiming.waveJSON(state).scratchdrom.lanes[0].diffOrder
    };
  }""",fixture)
  assert res['order']==['c:CK_c','t:CK_t'],res
  assert res['modes']==['high','high','mesh','low','low'],res
  assert res['eye'].startswith('M40 10L49 0') and 'L120 10' in res['eye'],res
  assert res['sub']==res['visio']=='tB5',res
  assert res['slope']==['M40 20L48 0','M80 0L92 20'],res
  assert res['wavejson']=='ct',res
  data=page.evaluate("""state=>{
    const svg=ScratchTiming.render(document.querySelector('#tagged'),state,true);
    return ScratchVisio.export(svg,state).toBase64()
  }""",fixture)
  with zipfile.ZipFile(io.BytesIO(base64.b64decode(data))) as package:
    xml=package.read('visio/pages/page1.xml')
    ET.fromstring(xml)
    assert b'tB5' in xml and b'Sub-eye' in xml and b'R/C' in xml
  print(json.dumps(res))

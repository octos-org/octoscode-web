"""Verify native Safari on an ephemeral macOS host. Only loopback fixture data."""
import base64,json,os,subprocess,time,urllib.request
from pathlib import Path
out=Path("safari-evidence");out.mkdir(exist_ok=True)
def call(method,path,data=None):
 req=urllib.request.Request('http://127.0.0.1:4444'+path,data=None if data is None else json.dumps(data).encode(),method=method,headers={'Content-Type':'application/json'})
 with urllib.request.urlopen(req,timeout=40) as res:return json.load(res)['value']
v=call('POST','/session',{'capabilities':{'alwaysMatch':{'browserName':'safari'}}})
sid='/session/'+v['sessionId']
def js(code):return call('POST',sid+'/execute/sync',{'script':code,'args':[]})
def screenshot(name):(out/(name+'.png')).write_bytes(base64.b64decode(call('GET',sid+'/screenshot')))
try:
 call('POST',sid+'/url',{'url':'http://localhost:4173/?desktop=settings'})
 for _ in range(100):
  if js("return !!document.querySelector('input[type=password]')"):break
  time.sleep(.15)
 assert js("return !!document.querySelector('input[type=password]')")
 caps=js("""return {ua:navigator.userAgent, fileHandling:'launchQueue' in window, installEvent:'onbeforeinstallprompt' in window, overlay:'windowControlsOverlay' in navigator, badge:typeof navigator.setAppBadge, installControl:[...document.querySelectorAll('button')].some(b=>b.textContent==='Install app')}""")
 assert 'Safari/' in caps['ua'] and not caps['installControl']
 screenshot('safari-browser')
 def el(css):return next(iter(call('POST',sid+'/element',{'using':'css selector','value':css}).values()))
 def fill(css,text):
  eid=el(css);call('POST',sid+'/element/'+eid+'/clear',{});call('POST',sid+'/element/'+eid+'/value',{'text':text})
 fill('#connection-origin','http://localhost:50080');fill('input[type=password]','two-modes-browse-e2e-token')
 js("document.querySelector('input[type=password]').form.requestSubmit()")
 for _ in range(120):
  if js("return Array.from(document.querySelectorAll('[role=dialog]')).some(d=>d.textContent.includes('Settings'))"):break
  time.sleep(.2)
 assert js("return Array.from(document.querySelectorAll('[role=dialog]')).some(d=>d.textContent.includes('Settings'))")
 assert js("return !location.search.includes('desktop=')")
 screenshot('safari-settings');(out/'results.json').write_text(json.dumps({'native':v['capabilities'],'support':caps,'launcherSettings':True},indent=2))
finally:call('DELETE',sid)

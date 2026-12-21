"""Local HTML5 maker. Only the application and indexed ZIP files are served."""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
from threading import RLock,Thread
from publish import publish,catalog
import base64,hashlib,io,json,mimetypes,os,re,tempfile,uuid,zipfile

ROOT=Path(__file__).resolve().parent
UI=ROOT/'docs' if (ROOT/'docs/index.html').exists() else ROOT/'outputs'/'new-year'
STORE=ROOT/'Кампании'
INDEX=STORE/'library.json'
LOCK=RLock()
def load():
    if not INDEX.exists():return None
    return json.loads(INDEX.read_text(encoding='utf8'))
def valid(ok):
    if not ok:raise ValueError('Invalid data')
def entry(rel):
    p=STORE/rel
    valid(not STORE.is_symlink() and not p.is_symlink() and not p.parent.is_symlink() and p.resolve().parent.parent==STORE.resolve() and p.suffix.lower()=='.zip')
    return p
def atomic(p,data):
    with tempfile.NamedTemporaryFile(dir=p.parent,delete=False) as f:
        f.write(data);f.flush();os.fsync(f.fileno())
    try:os.replace(f.name,p)
    finally:Path(f.name).unlink(missing_ok=True)
def slug(s):
    return re.sub(r'[/:\\\x00-\x1f]','_',s).strip(' .')[:65] or 'Untitled'
def save(req):
    valid(not STORE.is_symlink())
    old=load() or dict(version=0,items=[],campaigns=[])
    if req['version']!=old['version']:raise FileExistsError
    groups=req['campaigns'];items=req['items']
    valid(0<len(groups)<=10000 and len(items)<=100000)
    dirs={}
    for c in groups:
        key=c['id']
        valid(re.fullmatch('[a-zA-Z0-9_-]{1,60}',key) and key not in dirs and 0<len(c['name'])<=100)
        dirs[key]=slug(c['name'])+' ['+key+']'
    valid(req['current'] in dirs and req['mode'] in ['list','grid'])
    prev={a['id']:a for a in old['items']}
    STORE.mkdir(exist_ok=True)
    for name in dirs.values():
        folder=STORE/name
        valid(not folder.is_symlink())
        folder.mkdir(exist_ok=True)
    seen=set()
    for a in items:
        key=a['id']
        valid(re.fullmatch('[a-zA-Z0-9_./-]{1,180}',key) and key not in seen and a['c'] in dirs)
        seen.add(key)
        valid(a['name'].lower().endswith('.zip') and isinstance(a['title'],str) and 0<a['w']<=8192 and 0<a['h']<=8192)
        rel=dirs[a['c']]+'/'+slug(a['name'][:-4])+'--'+hashlib.sha256(key.encode()).hexdigest()[:10]+'.zip'
        p=entry(rel)
        if key in prev:
            before=prev[key];src=entry(before['file'])
            valid(src.is_file() and src.stat().st_size==before['bytes'])
            a.update(before)
            if p!=src and not (p.exists() and p.samefile(src)):
                data=src.read_bytes()
                valid(not p.exists() or p.read_bytes()==data)
                atomic(p,data)
        else:
            data=base64.b64decode(req['files'][key],validate=True)
            valid(len(data)==a['bytes'] and zipfile.is_zipfile(io.BytesIO(data)))
            valid(not p.exists() or p.read_bytes()==data)
            atomic(p,data)
        a['file']=rel
    state=dict(version=old['version']+1,campaigns=groups,items=items,current=req['current'],mode=req['mode'])
    atomic(INDEX,json.dumps(state,ensure_ascii=False,indent=2).encode())
    # Keep removed archives outside active campaigns. Never remove unrelated files.
    live={entry(a['file']).stat().st_ino for a in items}
    for a in old['items']:
        p=entry(a['file'])
        try:
            if p.exists() and p.stat().st_ino not in live:
                trash=ROOT/'.removed'
                if trash.is_symlink():continue
                trash.mkdir(exist_ok=True)
                os.replace(p,trash/(uuid.uuid4().hex+'-'+p.name))
        except OSError:pass
    for c in old['campaigns']:
        folder=STORE/(slug(c['name'])+' ['+c['id']+']')
        if folder.name not in dirs.values() and folder.name.casefold() not in [s.casefold() for s in dirs.values()]:
            try:folder.rmdir()
            except OSError:pass
    return state['version']
MARKER=ROOT/'.published-version'
running=False
failed=False

def status():
    if not MARKER.is_file():return 'disabled'
    if running:return 'sending'
    if failed:return 'failed'
    state=load()
    return 'sent' if not state or MARKER.read_text().strip()==str(state['version']) else 'pending'

def snapshot(target):
    with LOCK:
        state=load()
        catalog(state,lambda a:entry(a['file']).read_bytes(),target)
        return state['version']

def worker():
    global running,failed
    try:
        while True:
            sent=publish(snapshot)
            with LOCK:
                atomic(MARKER,str(sent).encode())
                if load()['version']==sent:
                    running=False
                    return
    except Exception as exc:
        print('Publication failed:',type(exc).__name__,flush=True)
        with LOCK:running=False;failed=True

def enqueue():
    global running,failed
    if status() in ('pending','failed'):
        running=True;failed=False
        Thread(target=worker,daemon=True).start()

class Handler(BaseHTTPRequestHandler):
    def send(self,body,kind='application/json',code=200):
        self.send_response(code)
        self.send_header('Content-Type',kind)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('X-Frame-Options','DENY')
        self.end_headers();self.wfile.write(body)
    def allowed(self):
        return self.headers.get('Host')=='127.0.0.1:'+str(self.server.server_port)
    def do_GET(self):
        if not self.allowed():return self.send_error(403)
        url=urlsplit(self.path)
        try:
            with LOCK:
                if url.path=='/api/status':return self.send(json.dumps(status()).encode())
                if url.path=='/api/library':
                    return self.send(json.dumps(load(),ensure_ascii=False).encode())
                if url.path=='/api/archive':
                    key=parse_qs(url.query)['id'][0]
                    item=next(a for a in load()['items'] if a['id']==key)
                    return self.send(entry(item['file']).read_bytes(),'application/zip')
            path=url.path if url.path!='/' else '/index.html'
            if path!='/index.html' and not re.fullmatch('/ui/[A-Za-z0-9_.-]+',path):return self.send_error(404)
            p=UI/path[1:]
            if not p.is_file() or p.is_symlink():return self.send_error(404)
            self.send(p.read_bytes(),mimetypes.guess_type(str(p))[0] or 'application/octet-stream')
        except Exception:return self.send_error(500)
    def do_POST(self):
        if not self.allowed() or self.headers.get('Origin')!='http://'+self.headers['Host'] or self.path not in ('/api/library','/api/publish') or self.headers.get('Content-Type')!='application/json':
            return self.send_error(403)
        try:
            n=int(self.headers['Content-Length'])
            if not 0<n<=256*1024*1024:return self.send_error(413)
            data=json.loads(self.rfile.read(n))
            with LOCK:
                if self.path=='/api/publish':
                    enqueue()
                    return self.send(json.dumps(status()).encode())
                version=save(data)
                enqueue()
        except FileExistsError:return self.send_error(409)
        except (ValueError,TypeError,KeyError):return self.send_error(400)
        except Exception:return self.send_error(500)
        self.send(json.dumps(dict(version=version)).encode())
if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',8771),Handler) as server:
        print('HTML5 maker · http://127.0.0.1:8771/',flush=True)
        with LOCK:enqueue()
        server.serve_forever()

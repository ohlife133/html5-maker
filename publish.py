"""Publish only the active catalog and imported ZIPs from the configured Mac."""
import hashlib, json, os, re, subprocess, tempfile
from pathlib import Path

REPO = 'https://github.com/ohlife133/html5-maker.git'

def catalog(state, read_zip, target):
    groups = [dict(id=c['id'], name=c['name']) for c in state['campaigns']]
    items = []
    folder = target / 'shared'
    if folder.is_symlink():
        raise ValueError('Unsafe destination')
    folder.mkdir(exist_ok=True)
    live = set()
    for a in state['items']:
        item = {k:a[k] for k in ('id','c','name','title','w','h','bytes','issues','frames','base') if k in a}
        if not item.get('base'):
            data = read_zip(a)
            if len(data) != a['bytes']:
                raise ValueError('ZIP size mismatch')
            digest = hashlib.sha256(data).hexdigest()
            item['digest'] = digest
            path = folder / (digest + '.zip')
            if path.is_symlink():
                raise ValueError('Unsafe path')
            if not path.exists():
                path.write_bytes(data)
            live.add(path)
        items.append(item)
    for path in folder.glob('*.zip'):
        if re.fullmatch('[a-f0-9]{64}\.zip',path.name) and path not in live:
            path.unlink()
    manifest = dict(version=state['version'], campaigns=groups, items=items)
    dest = target / 'shared.json'
    if dest.is_symlink():
        raise ValueError('Unsafe manifest')
    dest.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf8')

def publish(snapshot):
    with tempfile.TemporaryDirectory() as tmp:
        def run(*args):
            return subprocess.run(args,cwd=tmp,env=dict(os.environ,GIT_TERMINAL_PROMPT='0',
                PATH='/opt/homebrew/bin:/usr/local/bin:'+os.environ['PATH']),
                check=True,timeout=150,capture_output=True,text=True).stdout.strip()
        def git(*args):
            return run('git','-c','credential.helper=','-c','credential.helper=!gh auth git-credential',*args)
        if run('gh','api','user','--jq','.login').lower() != 'ohlife133':
            raise RuntimeError('Check GitHub account')
        git('clone','-q','--depth=1','--branch','main',REPO,'.')
        docs = Path(tmp)/'docs'
        if docs.is_symlink():
            raise ValueError('Unsafe directory')
        version = snapshot(docs)
        git('add','-A','--','docs/shared.json','docs/shared')
        if git('diff','--cached','--name-only'):
            git('-c','user.name=ohlife133','-c','user.email=104280000+ohlife133@users.noreply.github.com',
                'commit','-qm','Update banner library')
            git('push','origin','HEAD:main')
        return version

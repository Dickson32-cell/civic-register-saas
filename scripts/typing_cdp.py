# CDP probe: can the admin actually type in the create-unit inputs on prod?
# Fresh headless Chrome + session cookie -> /admin/users -> type -> report.
import json, subprocess, socket, time, os, base64, secrets, urllib.request

CHROME = r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
BASE = "https://civicdata-abdul-rashid-dicksons-projects.vercel.app"
WS_PORT = 9333
profile = os.path.join(os.environ.get("TMPDIR", os.environ["TMP"]), "cdp_typing_" + secrets.token_hex(4))
args = [CHROME, "--headless=new", f"--remote-debugging-port={WS_PORT}", f"--user-data-dir={profile}",
        "--window-size=1280,900", "--no-first-run", "about:blank"]
proc = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def http(path, mode=None, body=None):
    url = f"http://127.0.0.1:{WS_PORT}{path}"
    data = json.dumps(body).encode() if body else None
    req = urllib.request.Request(url, data=data, method=mode)
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read().decode())

ws = None
def connect():
    global ws
    for _ in range(40):
        try:
            tabs = http("/json")
            break
        except Exception:
            time.sleep(0.3)
    tab = tabs[0]
    s = socket.create_connection(("127.0.0.1", WS_PORT))
    key = base64.b64encode(secrets.token_bytes(16)).decode()
    s.sendall((f"GET {tab['webSocketDebuggerUrl'].replace('http://127.0.0.1:'+str(WS_PORT), '')} HTTP/1.1\r\n"
               f"Host: 127.0.0.1:{WS_PORT}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
               f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
    time.sleep(0.5); s.recv(4096)
    ws = s
    return tab

def send(id_, method, params=None):
    msg = {"id": id_, "method": method, "params": params or {}}
    head = json.dumps(msg).encode()
    mask = secrets.token_bytes(4)
    if len(head) < 126: hdr = bytes([0x81, 0x80 | len(head)])
    else: hdr = bytes([0x81, 0x80 | 126]) + len(head).to_bytes(2, "big")
    ws.sendall(hdr + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(head)))

def recv_until(id_, timeout=15):
    buf = b""
    ws.settimeout(timeout)
    while True:
        try: chunk = ws.recv(65536)
        except socket.timeout: return None
        buf += chunk
        while True:
            if len(buf) < 2: break
            ln = buf[1] & 0x7F
            off = 2
            if ln == 126:
                ln = int.from_bytes(buf[2:4], "big"); off = 4
            elif ln == 127:
                ln = int.from_bytes(buf[2:10], "big"); off = 10
            if len(buf) < off + ln: break
            payload = buf[off:off+ln].decode("utf-8", "replace")
            buf = buf[off+ln:]
            m = json.loads(payload)
            if m.get("id") == id_: return m
            if m.get("method") == "Runtime.exceptionThrown":
                print("PAGE-EXCEPTION:", m["params"].get("exceptionDetails", {}).get("text", "?")[:160])

try:
    tab = connect()
    # eval helper
    eid = [0]
    def ev(expr, await_p=False, timeout=20):
        eid[0] += 1; i = eid[0]
        send(i, "Runtime.evaluate", {"expression": expr, "awaitPromise": await_p, "returnByValue": True})
        r = recv_until(i, timeout)
        return ((r or {}).get("result", {}).get("result", {}) or {}).get("value")

    send(1, "Runtime.enable")
    send(2, "Page.enable")
    send(3, "Network.enable")
    eid[0] = 3
    # login for cookie
    import urllib.request as ur
    req = ur.Request(BASE + "/api/auth/login", data=json.dumps({"username": "admin", "password": "Admin2026demo"}).encode(),
                     headers={"content-type": "application/json"})
    with ur.urlopen(req) as r:
        cookie = (r.headers.get("Set-Cookie") or "").split(";")[0]
        print("login:", r.status)
    name, val = cookie.split("=", 1)
    eid[0] += 1
    send(eid[0], "Network.setCookie", {"name": name, "value": val, "url": BASE})
    recv_until(eid[0])
    eid[0] += 1
    send(eid[0], "Page.navigate", {"url": BASE + "/admin/users"})
    recv_until(eid[0])
    time.sleep(5)
    state = ev("(() => ({inputs: [...document.querySelectorAll('input.dp-in')].length, h2: document.querySelector('h2')?.textContent, hydrated: !!window.next}))()")
    print("state:", json.dumps(state))
    # typing test on the create name input + unit-card inputs
    expr = """
    (async () => {
      const out = {};
      const nameIn = [...document.querySelectorAll('input.dp-in')].find(i => (i.placeholder||'').includes('Field Team'));
      if (!nameIn) return {...out, error: 'name input not found'};
      nameIn.focus();
      document.execCommand('insertText', false, 'Typing Probe Dept');
      out.nameInput = nameIn.value;
      const reactOk = nameIn.value.length > 0;
      out.controlledTyped = reactOk;
      const kindSel = [...document.querySelectorAll('select.rg-select')].map(s => [...s.options].find(o=>o.selected)?.textContent);
      out.selects = kindSel;
      return out;
    })()"""
    got = ev(expr, await_p=True, timeout=20)
    print("typing result:", json.dumps(got))
    errors = ev("window.__errs || 'none'")
    print("done")
finally:
    try: proc.kill()
    except Exception: pass

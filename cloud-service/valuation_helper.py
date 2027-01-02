"""Windows hand-off for the SECURE Valuation website. Public reports only."""
import json
import queue
import secrets
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs

from efile import public_work, work_code, ReportError

SITE = 'https://securemeasurementassistant.info'


def code_from_text(value):
    value = value.strip()
    if value.lower().startswith('https://'):
        link = urlsplit(value)
        if link.netloc.lower() != 'vbgramgrep.dord.gov.in' or link.path.lower() != '/vbgramg/specific_work_rpt_dtl.aspx':
            raise ValueError('Paste a Chhattisgarh E-File link or the full work code.')
        value = parse_qs(link.query).get('work_code', [''])[0]
    return work_code(value)


class Delivery(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, preflight):
        srv = self.server
        if (self.headers.get('Origin') != SITE or self.path != '/work' or
                self.headers.get('Host') != f'127.0.0.1:{srv.server_port}' or
                time.monotonic() > srv.expires):
            self.send_error(403)
            return
        if not preflight:
            token = self.headers.get('X-Valuation-Key', '')
            with srv.lock:
                if srv.sent.is_set() or not secrets.compare_digest(token.encode(), srv.key.encode()):
                    self.send_error(403)
                    return
                srv.sent.set()
        self.send_response(204 if preflight else 200)
        self.send_header('Access-Control-Allow-Origin', SITE)
        self.send_header('Access-Control-Allow-Methods', 'GET')
        self.send_header('Access-Control-Allow-Headers', 'X-Valuation-Key')
        self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Type', 'application/json')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Length', '0' if preflight else str(len(srv.payload)))
        self.end_headers()
        if not preflight:
            self.wfile.write(srv.payload)

    def do_OPTIONS(self):
        self.reply(True)

    def do_GET(self):
        self.reply(False)


def offer(payload):
    # The fragment never reaches GitHub Pages. Only the Valuation tab can collect this work once.
    srv = ThreadingHTTPServer(('127.0.0.1', 0), Delivery)
    srv.payload = payload
    srv.sent = threading.Event()
    srv.lock = threading.Lock()
    srv.expires = time.monotonic()+180
    srv.key = secrets.token_hex(24)
    threading.Thread(target=srv.serve_forever, args=(0.1,), daemon=True).start()
    return srv, f'{SITE}/emb/#pc={srv.server_port}.{srv.key}'


def start():
    import tkinter as tk
    from tkinter import filedialog

    ui = tk.Tk()
    ui.title('SECURE   /   E-File helper')
    ui.configure(bg='#f4f7fc')
    ui.columnconfigure(0, weight=1)
    ui.resizable(True, False)
    box = tk.Frame(ui, bg='#f4f7fc', padx=24, pady=22)
    box.grid(sticky='ew')
    box.columnconfigure(0, weight=1)
    def label(text, row, size=10, weight='normal', color='#1b3554'):
        v=tk.Label(box, text=text, font=('Segoe UI',size,weight), bg='#f4f7fc',
                   anchor='w', justify='left', wraplength=480, fg=color)
        v.grid(row=row, sticky='ew', pady=4)
        return v
    label('SECURE    /    VALUATION',0,10,'bold','#056b60')
    label('Open a public E-File',1,18,'bold')
    label('Paste the full Chhattisgarh work code or the work detail link.',2)
    entry=tk.Entry(box,font=('Segoe UI',11),relief='solid',borderwidth=1,width=48)
    entry.grid(row=3,sticky='ew',ipady=7,pady=6)
    status=label('This helper reads the official public report. No portal data is changed.',5)
    label('Keep this window open while Valuation reads the report. If the browser blocks local access, save the file and use Import saved file on the website.',7,9,color='#425878')
    result=queue.Queue()
    server=payload=None
    def stop():
        nonlocal server
        if server:
            server.shutdown()
            server.server_close()
            server=None
    def read(code):
        try:
            result.put(public_work(code))
        except ReportError as err:
            result.put(str(err))
        except Exception:
            result.put('Could not read the public report. Check the connection and try again.')
    def save():
        if not payload:
            return
        name=filedialog.asksaveasfilename(parent=ui,title='Save work file',defaultextension='.json',
                                         initialfile='SECURE-Work.json',filetypes=[('Work file','*.json')])
        if name:
            try:
                with open(name,'wb') as file:
                    file.write(payload)
                status.config(text='Saved. Choose Import saved file on the Valuation page.')
            except OSError:
                status.config(text='File could not be saved. Choose another location.')
    def collect():
        nonlocal server,payload
        try:
            record=result.get_nowait()
        except queue.Empty:
            ui.after(150,collect)
            return
        lookup.config(state='normal')
        entry.config(state='normal')
        if isinstance(record,str):
            status.config(text=record)
            return
        payload=json.dumps(record,ensure_ascii=False).encode()
        saveButton.config(state='normal')
        try:
            server,url=offer(payload)
            status.config(text='Opening Valuation. Allow local access in your browser to receive this report.')
            if not webbrowser.open(url):
                status.config(text='Save the work file, then import it on the Valuation page.')
        except OSError:
            status.config(text='Could not open a local connection. Save and import the file instead.')
    def monitor():
        if server and (server.sent.is_set() or time.monotonic()>server.expires):
            status.config(text='Report sent. Check the work and choose Open work in your browser.' if server.sent.is_set() else
                          'The hand-off expired. You can still save the file here.')
            stop()
        ui.after(500,monitor)
    def run():
        nonlocal payload
        if lookup.cget('state')=='disabled':
            return
        try:
            code=code_from_text(entry.get())
        except ValueError as e:
            status.config(text=str(e))
            return
        stop()
        payload=None
        entry.config(state='disabled')
        lookup.config(state='disabled')
        saveButton.config(state='disabled')
        status.config(text='Reading sanction details and measurement books…')
        threading.Thread(target=read,args=(code,),daemon=True).start()
        ui.after(150,collect)
    lookup=tk.Button(box, text='Read work and open Valuation', command=run, bg='#1e50c8', fg='white',
                     font=('Segoe UI',11,'bold'),relief='flat',pady=8)
    lookup.grid(row=4, sticky='ew', pady=8)
    saveButton=tk.Button(box,text='Save work file',command=save,state='disabled',bg='white',
                         fg='#1b3554',font=('Segoe UI',10,'bold'),pady=5)
    saveButton.grid(row=6,sticky='ew',pady=6)
    entry.bind('<Return>',lambda e:run())
    entry.focus_set()
    monitor()
    ui.mainloop()
    stop()


if __name__=='__main__':
    start()

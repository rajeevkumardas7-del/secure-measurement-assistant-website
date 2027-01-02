"""Read public Chhattisgarh e-Work reports. No portal account or editing endpoints."""
import http.cookiejar
import json
import re
import threading
import time
import socket
import ssl
from urllib.error import HTTPError, URLError
from decimal import Decimal
from pathlib import Path
from urllib.parse import urljoin, urlencode, urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler, HTTPCookieProcessor

from bs4 import BeautifulSoup

HOST = 'vbgramgrep.dord.gov.in'
SEARCH = 'https://vbgramgrep.dord.gov.in/vbgramg/specific_work_search_rpt.aspx?page=s&lflag=eng&state_name=CHHATTISGARH&state_code=33&fin_year=2026-2027&source=national&Digest=HSSiUIUb3K2R29Xdi4pATQ'
DETAIL = '/vbgramg/specific_work_rpt_dtl.aspx'
PAGES = {urlsplit(SEARCH).path, DETAIL, '/vbgramg/state_html/dpcapprove_workdetail.aspx', '/vbgramg/viewmbework.aspx'}
PREFIX = 'ContentPlaceHolder1_'
# The first four digits can refer to an older district after a block transfer.
DISTRICTS = {b: d for d, blocks in json.loads(Path(__file__).with_name('cg-blocks.json').read_text()).items() for b in blocks}
slots = threading.BoundedSemaphore(2)


class ReportError(Exception):
    pass


def work_code(value):
    code = str(value or '').strip().upper()
    if not re.fullmatch(r'33[0-9]{8}/(?:[A-Z0-9_-]{1,20}/){1,6}[A-Z0-9_-]{1,32}', code):
        raise ValueError('Paste the complete Chhattisgarh work code, including all slashes.')
    return code


def text(cell):
    return ' '.join(cell.stripped_strings).strip() if cell else ''


def norm(value):
    return re.sub(r'[\s\W_]+', '', value.casefold())


def number(value):
    raw = str(value).strip().replace(',', '')
    if not re.fullmatch(r'\d{1,13}(?:\.\d{0,16})?|\.\d{1,16}', raw):
        raise ReportError('A quantity, price or amount could not be read. Check the report.')
    return raw


def columns(tr):
    return [text(c) for c in tr.find_all(['td', 'th'], recursive=False)]


def records(table):
    if not table:
        return
    heads = []
    for tr in table.find_all('tr'):
        if tr.find_parent('table') is not table:
            continue
        cells = columns(tr)
        if tr.find('th', recursive=False):
            heads = [norm(v) for v in cells]
        elif heads and len(heads) == len(cells) and any(cells):
            yield dict(zip(heads, cells)), tr


def official(url):
    p = urlsplit(url)
    if p.scheme != 'https' or p.netloc.lower() != HOST or p.path.lower() not in PAGES:
        raise ReportError('Unexpected destination in the public report. Open E-File to check it.')
    return url


class OfficialOnly(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, code, msg, headers, official(newurl))


class PublicFile:
    def __init__(self):
        self.opener = build_opener(OfficialOnly(), HTTPCookieProcessor(http.cookiejar.CookieJar()))
        self.deadline = time.monotonic() + 78

    def load(self, url, fields=None):
        left = self.deadline - time.monotonic()
        if left < 1:
            raise ReportError('The public report took too long. Import a Windows draft or try again.')
        req = Request(official(url), urlencode(fields).encode() if fields is not None else None,
                      {'User-Agent': 'Mozilla/5.0 (compatible; SECURE Valuation; public work report)'})
        try:
            with self.opener.open(req, timeout=min(left, 18)) as res:
                self.url = official(res.geturl())
                data = res.read(4_000_001)
        except HTTPError as exc:
            raise ReportError(f'E-File returned HTTP {exc.code}. Open the official report or import a saved work.') from exc
        except OSError as exc:
            cause = exc.reason if isinstance(exc, URLError) else exc
            if isinstance(cause, ssl.SSLError):
                reason = 'The secure connection to E-File could not be verified.'
            elif isinstance(cause, socket.gaierror):
                reason = 'The E-File address could not be resolved.'
            elif isinstance(cause, TimeoutError):
                reason = 'E-File timed out.'
            elif isinstance(cause, ConnectionError):
                reason = 'The E-File server closed or refused the connection.'
            else:
                reason = 'The public E-File network is unreachable.'
            raise ReportError(reason+' Retry or import a saved work.') from exc
        if len(data) > 4_000_000:
            raise ReportError('This public report is too large. Import the saved Windows draft.')
        self.page = BeautifulSoup(data, 'html.parser')

    def element(self, suffix):
        return self.page.find(id=PREFIX + suffix)

    def post(self, target='', argument='', changes=None):
        form = self.page.find('form')
        if not form:
            raise ReportError('The E-File search form is unavailable. Try the saved file option.')
        values = {}
        for el in form.select('input[name],select[name]'):
            if el.has_attr('disabled') or el.get('type') in ('submit','reset','button','image','file'):
                continue
            if el.get('type') in ('radio','checkbox') and not el.has_attr('checked'):
                continue
            if el.name == 'select':
                opt = el.find('option', selected=True) or el.find('option')
                if opt:
                    values[el['name']] = opt.get('value', text(opt))
            else:
                values[el['name']] = el.get('value', '')
        values.update(changes or {})
        values.update(__EVENTTARGET=target, __EVENTARGUMENT=argument)
        self.load(urljoin(self.url, form.get('action') or self.url), values)

    def select(self, suffix, code):
        field = self.element(suffix)
        option = field.find('option', value=code) if field else None
        if not option:
            raise ReportError('The work location or financial year was not found. Check the code on E-File.')
        if not option.has_attr('selected'):
            self.post(field['name'], changes={field['name']: code})
        return text(option)

    def lookup(self, code):
        district = DISTRICTS.get(code[:7], code[:4])
        self.load(SEARCH)
        meta = {'code': code}
        for name, field, value in [('District','ddl_dist',district), ('Block','ddl_blk',code[:7]),
                                   ('panchayat','ddl_pan',code[:10]), ('Financial Year','ddlFin_year','ALL')]:
            meta[name] = self.select(field, value)
        self.post(changes={'ctl00$ContentPlaceHolder1$txtsearchwork': code,
                           'ctl00$ContentPlaceHolder1$Button1': 'Search'})
        matches = set()
        for link in self.page.find_all('a', href=True):
            target = urljoin(self.url, link['href'])
            if urlsplit(target).path.lower() != DETAIL:
                continue
            row = link.find_parent('tr')
            if row and code in [s.upper() for s in columns(row)]:
                matches.add(official(target))
        if len(matches) != 1:
            raise ReportError('No unique public E-File was found. Check the full code or import a saved work.')
        self.load(matches.pop())
        info = {}
        for tr in self.page.select('#ContentPlaceHolder1_tbl tr'):
            cells = columns(tr)
            for k, label in enumerate(cells[:-1]):
                if label.endswith(':'):
                    info[norm(label)] = cells[k+1]
        if info.get('workcode','').upper() != code:
            raise ReportError('Returned work code does not match. No data was imported.')
        meta['name'] = info.get('workname', '')
        meta['Financial Year'] = info.get('sanctionyear') or info.get('finacialyearworkcreated','')
        def document(label):
            links = [a['href'] for tr in self.page.select('#ContentPlaceHolder1_gvw_data tr')
                     if label in text(tr) for a in tr.select('a[href]')]
            return official(urljoin(self.url,links[0])) if len(links)==1 else None
        return meta, document('Copy of Technical Estimate and Design'), document('Copy of Measurement Book')

    def sanctioned(self, url, meta):
        if not url:
            raise ReportError('No technical sanction is linked to this work. Import its estimate PDF.')
        self.load(url)
        for tr in self.page.select('tr'):
            c = [norm(x) for x in columns(tr)]
            if 'unskilled' in c and (following := tr.find_next_sibling('tr')):
                row = columns(following)
                i = c.index('unskilled')
                if i<len(row) and row[i]:
                    meta['Total Sanction Unskilled Labour'] = number(row[i])
                    break
        rows = []
        for r, _ in records(self.element('grid_act')):
            name = r.get('activitytakenuponmusteroll') or r.get('activitytakenuponmusterroll')
            if name:
                rows.append({'name':name,'code':r.get('activitycode',''),'unit':r.get('unit',''),
                             'sanction_quantity':number(r['quantity']), 'unit_price':number(r['unitpriceinrs']),
                             'total':number(r['totalinrs'])})
        if not rows:
            raise ReportError('The sanctioned activity table could not be read. Import the estimate PDF.')
        materials = []
        for r, _ in records(self.element('GridView1')):
            m = re.fullmatch(r'([a-zA-Z]*\d+)\s*-\s*(.+)',r.get('material',''))
            if m:
                materials.append(dict(code=m[1],name=m[2],quantity=number(r['quantity']),
                                      balance=number(r['balancequantity']), rate=number(r['unitpriceinrs']),
                                      unit=r.get('unit','')))
        meta['e_file_materials'] = materials
        return rows

    def advance(self, table, page):
        grid = self.element(table)
        if not grid:
            return False
        for link in grid.select('a[href]'):
            post = re.search(r"__doPostBack\('([^']*)','Page\$(\d+|Next)'\)", link['href'],re.I)
            if post and post[2].lower() in ('next', str(page+1)):
                if page>=100:
                    raise ReportError('Too many pages to read. Use the Windows draft.')
                self.post(post[1], 'Page$'+post[2])
                if not self.element(table) or str(self.element(table))==str(grid):
                    raise ReportError('The Measurement Book did not advance to the next page.')
                return True
        return False

    def read_book(self, tr, entry, year):
        ident = entry['mbid']
        a = tr.select_one('a[id*="mbid" i]')
        post = re.search(r"__doPostBack\('([^']+)',\s*''\)", a['href']) if a else None
        if not post or text(a)!=ident:
            raise ReportError('Cannot open one of the listed measurement books.')
        self.post(post[1])
        rows = []
        roll = text(self.element('ms'))
        page = 1
        while True:
            for r, _ in records(self.element('grdinfo')):
                if not r.get('activityname'):
                    continue
                if r.get('mbid')!=ident:
                    raise ReportError('Measurement Book ID differs from the selected record.')
                rows.append(dict(name=r['activityname'],code=r.get('activitycode',''),quantity=number(r['activityquantity']),
                                 unit_price=number(r['activityunitcost']),total=number(r['totalcost'])))
            if not self.advance('grdinfo',page):
                break
            page+=1
        if not rows:
            raise ReportError('One measurement book has no readable activity rows.')
        return dict(id=ident,work_code=entry['workcode'],measurement_book=ident,year=year,
                    measurement_date=entry['measurementdate'],muster_roll=roll,
                    measurement_period=entry.get('measurementpriod') or entry.get('measurementperiod',''),
                    person_days=entry.get('personday',''),labaur_cost=entry.get('labaurcost',''),rows=rows)

    def books(self, url, meta):
        if not url:
            return [], ['Measurement Book link unavailable']
        self.load(url)
        selector=self.element('ddlFin_year')
        chosen=selector.find('option',selected=True) if selector else None
        selected=text(chosen)
        if not re.fullmatch(r'\d{4}-\d{4}',selected):
            raise ReportError('No financial year is selected on the Measurement Book.')
        start=meta['Financial Year']
        years=[selected]
        missing=[]
        if re.fullmatch(r'\d{4}-\d{4}',start) and start<=selected:
            years=[f'{i}-{i+1}' for i in range(int(selected[:4]),int(start[:4])-1,-1)]
        elif not start:
            missing.append('Sanction year unknown')
        books=[]
        seen=set()
        for index,year in enumerate(years):
            if index:
                self.load(url)
                self.select('ddlFin_year',year)
            page=1
            while True:
                current=list(records(self.element('wkcddata_grd')))
                if not current:
                    missing.append(year+' · no records returned')
                    break
                for r,_ in current:
                    if not r.get('mbid'):
                        continue
                    if r.get('workcode','').upper()!=meta['code']:
                        raise ReportError('A Measurement Book belongs to a different work.')
                    if r['mbid'] in seen:
                        continue
                    row=next((tr for record,tr in records(self.element('wkcddata_grd'))
                              if record.get('mbid')==r['mbid'] and record.get('workcode')==r['workcode']),None)
                    if not row:
                        raise ReportError('The book list changed. Repeat the search.')
                    books.append(self.read_book(row,r,year))
                    seen.add(r['mbid'])
                if not self.advance('wkcddata_grd',page):
                    break
                page+=1
        return books, missing


def reconcile(rows,books):
    by_name={}
    for r in rows:
        by_name.setdefault(norm(r['name']),[]).append(r)
    for r in rows:
        r['previous_quantity']='0'
    for book in books:
        for line in book['rows']:
            matched=by_name.get(norm(line['name']),[])
            if len(matched)!=1:
                matched=[r for r in matched if r.get('code') and r['code']==line['code']]
            if len(matched)!=1:
                raise ReportError('A previous activity is missing or ambiguous. Check the estimate or import a verified draft.')
            a=matched[0]
            if a.get('code') and line['code'] and a['code']!=line['code']:
                raise ReportError('The same activity has different item codes. Review the saved work file.')
            a['code']=a.get('code') or line['code']
            a['previous_quantity']=format(Decimal(a['previous_quantity'])+Decimal(line['quantity']),'f')


def public_work(code):
    code=work_code(code)
    if not slots.acquire(blocking=False):
        raise ReportError('E-File lookup is busy. Please try again shortly.')
    try:
        reader=PublicFile()
        meta,tech,mb=reader.lookup(code)
        rows=reader.sanctioned(tech,meta)
        books,missing=reader.books(mb,meta)
        reconcile(rows,books)
        return dict(work_code=code,work=meta,rows=rows,books=books,unavailable_years=missing)
    finally:
        slots.release()

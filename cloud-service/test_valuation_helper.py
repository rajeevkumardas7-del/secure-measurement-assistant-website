import json
import unittest
from urllib.error import HTTPError
from urllib.request import Request, build_opener, ProxyHandler

from valuation_helper import SITE, offer, code_from_text


class DeliveryTest(unittest.TestCase):
    def test_only_code_or_official_detail_link(self):
        self.assertEqual(code_from_text('https://vbgramgrep.dord.gov.in/vbgramg/specific_work_rpt_dtl.aspx?work_code=3300000000%2Fif%2F1'), '3300000000/IF/1')
        with self.assertRaises(ValueError):
            code_from_text('https://elsewhere.invalid/?work_code=3300000000/IF/1')

    def test_one_report_for_the_website_only(self):
        server, url = offer(b'{"test":1}')
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        dest = f'http://127.0.0.1:{server.server_port}/work'
        self.assertTrue(url.startswith(SITE+'/emb/#pc='))
        def call(origin, key, verb='GET'):
            req=Request(dest, headers={'Origin': origin, 'X-Valuation-Key': key}, method=verb)
            return build_opener(ProxyHandler({})).open(req, timeout=4)
        with call(SITE, '', 'OPTIONS') as res:
            self.assertEqual(res.headers['Access-Control-Allow-Origin'], SITE)
        for origin,key in [('https://elsewhere.invalid',server.key), (SITE,'')]:
            with self.assertRaises(HTTPError) as ex:
                call(origin,key)
            self.assertEqual(ex.exception.code,403)
        with call(SITE,server.key) as res:
            self.assertEqual(json.load(res),{'test':1})
        with self.assertRaises(HTTPError):
            call(SITE,server.key)

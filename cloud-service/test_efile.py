import unittest
from unittest.mock import Mock
from urllib.error import HTTPError
from bs4 import BeautifulSoup
from efile import (work_code, official, SEARCH, DISTRICTS, PublicFile,
                   reconcile, ReportError)


class Reports(unittest.TestCase):
    def test_official_server_error_does_not_expose_request(self):
        reader = PublicFile()
        reader.opener.open = Mock(side_effect=HTTPError(SEARCH, 403, 'denied', {}, None))
        with self.assertRaisesRegex(ReportError, 'HTTP 403') as result:
            reader.load(SEARCH)
        self.assertNotIn('Digest', str(result.exception))

    def test_accepts_codes_only_and_constrains_destinations(self):
        self.assertEqual(work_code(' 3300000000/if/123 '),'3300000000/IF/123')
        self.assertEqual(official(SEARCH),SEARCH)
        self.assertEqual(len(DISTRICTS),146)
        for bad in ('','code','3300000000/IF/','3300000000/IF/123?redirect','https://elsewhere.invalid'):
            with self.assertRaises(ValueError):
                work_code(bad)
        for bad in ('https://elsewhere.invalid/vbgramg/viewmbework.aspx','https://vbgramgrep.dord.gov.in/other'):
            with self.assertRaises(ReportError):
                official(bad)

    def test_sanction_uses_named_columns_and_printed_amount(self):
        r=PublicFile()
        r.load=lambda url: None
        r.page=BeautifulSoup("""<table id=ContentPlaceHolder1_grid_act>
            <tr><th>Quantity</th><th>Activity taken upon musteroll</th>
            <th>Unit Price (in Rs.)</th><th>Total (in Rs.)</th></tr>
            <tr><td>50</td><td>Site clearance</td><td>3.37</td><td>168.48</td></tr>
            </table>""",'html.parser')
        a=r.sanctioned('public',{})[0]
        self.assertEqual((a['name'],a['sanction_quantity'],a['total']),('Site clearance','50','168.48'))

    def test_reconcile_uses_decimal_and_rejects_ambiguous_history(self):
        rows=[{'name':'A - test'},{'name':'Other'}]
        books=[{'rows':[{'name':'A test','quantity':qty,'code':'A1'}]} for qty in ('1.5','0.35')]
        reconcile(rows,books)
        self.assertEqual((rows[0]['code'],rows[0]['previous_quantity']),('A1','1.85'))
        self.assertEqual(rows[1]['previous_quantity'],'0')
        with self.assertRaises(ReportError):
            reconcile(rows+[dict(rows[0])],books)

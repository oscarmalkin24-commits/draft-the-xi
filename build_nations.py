"""Generate index-aligned squad nationality codes from the recorded data release.
Usage: uv run --with duckdb python build_nations.py <extracted release directory>.
Unknown or conflicting listed codes remain unknown. No inference from names.
"""
import collections
import json
from pathlib import Path
import re
import sys
import duckdb

root = Path(__file__).resolve().parent
source = Path(sys.argv[1])
data = json.loads((root / 'squads.js').read_text().removeprefix('window.DRAFT_DATA=').strip().removesuffix(';'))
# Source rows mix FIFA codes with alternative codes from squad articles.
aliases = {
    'ABW':'ARU','AGO':'ANG','BGR':'BUL','BRD':'GER','BUR':'BFA','CAR':'CTA','CAF':'CTA','CHE':'SUI',
    'CHL':'CHI','CRI':'CRC','CUR':'CUW','DEU':'GER','DNK':'DEN','DRC':'COD','RDC':'COD','DZA':'ALG','EIR':'IRL',
    'ESA':'SLV','FAS':'FRO','GBS':'GNB','GDL':'GLP','GEQ':'EQG','GIN':'GUI','GMB':'GAM','GNQ':'EQG','GPE':'GLP',
    'GRC':'GRE','GYF':'GUF','HND':'HON','HRV':'CRO','HTI':'HAI','INA':'IDN','IRE':'IRL','IRI':'IRN','JAP':'JPN',
    'KOS':'KVX','XKX':'KVX','LAT':'LVA','LIT':'LTU','LKA':'SRI','MDG':'MAD','MRT':'MTN','MUS':'MRI','NER':'NIG',
    'NGR':'NGA','NLD':'NED','NMK':'MKD','OMN':'OMA','PRI':'PUR','PRT':'POR','PRY':'PAR','ROK':'KOR','ROM':'ROU',
    'SAU':'KSA','SER':'SRB','SLO':'SVN','SMA':'SXM','SPA':'ESP','SUD':'SDN','SWI':'SUI','TCD':'CHA','TGO':'TOG',
    'TTO':'TRI','URY':'URU','ZAF':'RSA','ZMB':'ZAM','ZWE':'ZIM','ARE':'UAE'
}
# The same source release has labels for most normalized codes.
extra_labels = {'ENG':'England','SCO':'Scotland','WAL':'Wales','NIR':'Northern Ireland','KVX':'Kosovo',
                'GUF':'French Guiana','MTQ':'Martinique','GLP':'Guadeloupe','GBR':'Great Britain',
                'SXM':'Sint Maarten','JER':'Jersey','COG':'Congo'}
lookup = collections.defaultdict(set)
db = duckdb.connect()
for league, year, club, name, qid, code in db.execute('''
    SELECT competition, season, club, player, player_qid, nationality
    FROM read_parquet(?) WHERE confidence = 'attested' AND position IN ('GK','DF','MF','FW')
    AND nationality IS NOT NULL AND length(trim(player)) > 0
''', [str(source / 'squad' / '*.parquet')]).fetchall():
    code = code.strip().upper()
    if re.fullmatch('[A-Z]{3}', code) and code not in {'UNK','NAT','NIL','NAN','NUL','XXX','TBD'}:
        lookup[league, year, club, qid or name.casefold()].add(aliases.get(code,code))
labels = dict(db.execute('''SELECT fifa_code, min(name) FROM read_parquet(?)
    WHERE fifa_code IS NOT NULL AND name IS NOT NULL GROUP BY fifa_code''',
    [str(source / 'national_team' / '*.parquet')]).fetchall())
labels.update(extra_labels)
vectors, counts = [], collections.Counter()
for league, year, club, _, _, players in data['clubs']:
    row = []
    for _, _, qid in players:
        values = lookup[league, year, club, qid]
        code = next(iter(values)) if len(values) == 1 else '---'
        if code not in labels:
            code = '---'
        counts[code] += 1
        row.append(code)
    vectors.append(''.join(row))
known = sum(counts.values()) - counts['---']
print(f'{known} / {sum(counts.values())} squad entries; codes without labels: {sorted(set(counts)-set(labels))}')
used = set(counts)-{'---'}
result = {'listed':known,'codes':{code:labels.get(code,code) for code in sorted(used)},'rows':vectors}
(root / 'nation-data.js').write_text('// OpenFootballBase-Data data-1.48.1 / Wikipedia contributors, CC BY-SA 4.0. See README.\nwindow.XINations='+json.dumps(result, ensure_ascii=True, separators=(',',':'))+';\n')

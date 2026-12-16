import collections, json, pathlib, re, duckdb, urllib.parse
site=pathlib.Path('.'); db=duckdb.connect()
leagues={'ENG-PL':'Premier League','ESP-LL':'La Liga','ITA-SA':'Serie A','DEU-BL':'Bundesliga','FRA-L1':'Ligue 1','NLD-ED':'Eredivisie','PRT-PL':'Primeira Liga','ENG-CH':'EFL Championship','SCO-L1':'Scottish Premiership','BEL-PL':'Belgian Pro League','TUR-SL':'Süper Lig','USA-MLS':'MLS'}
L=','.join(repr(k) for k in leagues)
filter=f"competition IN ({L}) AND season BETWEEN '2014/15' AND '2025/26'"
source_sets=collections.defaultdict(list)
for lg,year,club,lang,title,rev in db.sql(f"select competition,season,club,source_lang,source_title,source_revid from 'source/squad_source/*.parquet' where {filter} order by rank,source_lang").fetchall():
 if lang and title and re.fullmatch('[a-z-]+',lang):
  ref=f'https://{lang}.wikipedia.org/w/index.php?oldid={rev}' if rev else f'https://{lang}.wikipedia.org/wiki/{urllib.parse.quote(title.replace(" ","_"))}'
  if ref not in source_sets[lg,year,club]: source_sets[lg,year,club].append(ref)
ppg={}
for lg,year,club,n,pp in db.sql(f"""WITH m AS (select * from 'source/match/*.parquet' where {filter} and ft_home>=0 and ft_away>=0), games AS (select competition,season,home_club club,ft_home gf,ft_away ga from m union all select competition,season,away_club,ft_away,ft_home from m) select competition,season,club,count(*), avg(case when gf>ga then 3 when gf=ga then 1 else 0 end) from games where length(club)>0 group by 1,2,3 having count(*)>=18""").fetchall():
 ppg[lg,year,club]=round(float(pp)*100)
clubs=collections.defaultdict(dict)
for lg,year,club,p,q,pos in db.sql(f"select competition,season,club,player,player_qid,position from 'source/squad/*.parquet' where {filter} AND confidence='attested' and position in ('GK','DF','MF','FW') and length(trim(player))>0 order by competition,season,club,player,position,player_qid").fetchall():
 key=lg,year,club
 if not source_sets[key]: continue
 ident=q or p.casefold()
 if ident not in clubs[key]: clubs[key][ident]=[p,pos,ident]
records=[]
for key,player_map in sorted(clubs.items()):
 if len(player_map)<8: continue
 lg,year,club=key
 records.append([lg,year,club,ppg.get(key),source_sets[key],list(player_map.values())])
for code,name in leagues.items():
 r=[x for x in records if x[0]==code]; print(name,len(r),sum(len(x[5]) for x in r),len({x[1] for x in r}),sum(x[3] is not None for x in r))
print('total',len(records),sum(len(x[5]) for x in records))
meta={'leagues':leagues, 'version':'1', 'clubSeasons':len(records), 'entries':sum(len(x[5]) for x in records)}
site.joinpath('squads.js').write_text('window.DRAFT_DATA='+json.dumps({'meta':meta,'clubs':records},ensure_ascii=False,separators=(',',':')).replace('\u2028','\\u2028').replace('\u2029','\\u2029')+';\n')

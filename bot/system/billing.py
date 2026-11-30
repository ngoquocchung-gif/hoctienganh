import calendar
import json
import re
import sqlite3
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from system import config, learner

PLANS = {
    '1m': {'name':'VIP 1 tháng','days':30,'price_env':'VIP_PRICE_1M','quota_env':'VIP_QUOTA_1M'},
    '3m': {'name':'VIP 3 tháng','days':90,'price_env':'VIP_PRICE_3M','quota_env':'VIP_QUOTA_3M'},
    '6m': {'name':'VIP 6 tháng','days':180,'price_env':'VIP_PRICE_6M','quota_env':'VIP_QUOTA_6M'},
    '1y': {'name':'VIP 1 năm','days':365,'price_env':'VIP_PRICE_1Y','quota_env':'VIP_QUOTA_1Y'},
}
DEFAULT_PRICES={'VIP_PRICE_1M':99000,'VIP_PRICE_3M':249000,'VIP_PRICE_6M':399000,'VIP_PRICE_1Y':699000}
DEFAULT_QUOTAS={'VIP_QUOTA_1M':500,'VIP_QUOTA_3M':700,'VIP_QUOTA_6M':1000,'VIP_QUOTA_1Y':1500}

def _env_int(name, default):
    try:return max(0,int(getattr(config.os,'getenv')(name,str(default))))
    except Exception:return default

def plan_info(code):
    p=PLANS[code]
    return {**p,'price':_env_int(p['price_env'],DEFAULT_PRICES[p['price_env']]),'quota':_env_int(p['quota_env'],DEFAULT_QUOTAS[p['quota_env']])}

FREE_FEATURES = {
    'lesson', 'vocab', 'grammar', 'quiz', 'listening', 'writing', 'speaking_basic',
}
VIP_FEATURES = {
    'chat', 'roleplay', 'speaking_advanced', 'pronunciation', 'ai_tutor', 'personalized', 'exam',
}

def is_vip(chat_id):
    s=get_subscription(chat_id)
    return bool(s and s.get('status') == 'active' and float(s.get('expires_at') or 0) > _now())

def feature_allowed(chat_id, feature):
    if feature in FREE_FEATURES:
        return True
    if feature in VIP_FEATURES:
        return is_vip(chat_id)
    return True

def feature_label(feature):
    return {
        'chat':'💬 Hội thoại AI tự do',
        'roleplay':'🎭 Hội thoại tình huống',
        'speaking_advanced':'🎤 Speaking Coach nâng cao',
        'pronunciation':'🔊 Phân tích phát âm',
        'ai_tutor':'🤖 AI Tutor',
        'personalized':'🧠 Học cá nhân hóa',
        'exam':'🎓 Luyện thi IELTS và SAT',
    }.get(feature, 'Tính năng này')

def _now(): return time.time()

def _month_key(ts=None):
    return datetime.fromtimestamp(ts or _now(), timezone.utc).strftime('%Y-%m')

def _order_code(): return str(int(time.time()*1000))[-12:] + str(uuid.uuid4().int % 1000).zfill(3)

_BILLING_DB_READY = False


def init_db():
    global _BILLING_DB_READY
    if _BILLING_DB_READY:
        return
    learner.init_db()
    c=learner.db()
    c.executescript('''
    CREATE TABLE IF NOT EXISTS vip_plans(id TEXT PRIMARY KEY,name TEXT NOT NULL,days INTEGER NOT NULL,price INTEGER NOT NULL,monthly_quota INTEGER NOT NULL,enabled INTEGER DEFAULT 1,updated_at REAL NOT NULL);
    CREATE TABLE IF NOT EXISTS vip_orders(id INTEGER PRIMARY KEY AUTOINCREMENT,order_code TEXT UNIQUE NOT NULL,chat_id INTEGER NOT NULL,bot_id INTEGER DEFAULT 0,plan_id TEXT NOT NULL,amount INTEGER NOT NULL,status TEXT DEFAULT 'pending',created_at REAL NOT NULL,paid_at REAL,expires_at REAL,metadata_json TEXT DEFAULT '{}');
    CREATE INDEX IF NOT EXISTS idx_vip_orders_chat ON vip_orders(chat_id,created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_vip_orders_status ON vip_orders(status,created_at);
    CREATE TABLE IF NOT EXISTS vip_subscriptions(chat_id INTEGER PRIMARY KEY,plan_id TEXT NOT NULL,status TEXT DEFAULT 'active',started_at REAL NOT NULL,expires_at REAL NOT NULL,updated_at REAL NOT NULL,source_order_id INTEGER,FOREIGN KEY(source_order_id) REFERENCES vip_orders(id));
    CREATE TABLE IF NOT EXISTS payment_transactions(id INTEGER PRIMARY KEY AUTOINCREMENT,provider TEXT NOT NULL,provider_transaction_id TEXT NOT NULL,order_code TEXT,chat_id INTEGER,amount INTEGER,description TEXT,bank_code TEXT,transaction_time TEXT,raw_payload TEXT NOT NULL,created_at REAL NOT NULL,UNIQUE(provider,provider_transaction_id));
    CREATE INDEX IF NOT EXISTS idx_payment_order ON payment_transactions(order_code);
    CREATE TABLE IF NOT EXISTS ai_usage(chat_id INTEGER NOT NULL,period TEXT NOT NULL,used INTEGER DEFAULT 0,updated_at REAL NOT NULL,PRIMARY KEY(chat_id,period));
    ''')
    order_columns={r['name'] for r in c.execute('PRAGMA table_info(vip_orders)').fetchall()}
    if 'notification_attempt_at' not in order_columns:
        c.execute('ALTER TABLE vip_orders ADD COLUMN notification_attempt_at REAL')
    if 'notification_sent_at' not in order_columns:
        c.execute('ALTER TABLE vip_orders ADD COLUMN notification_sent_at REAL')
    if 'notification_attempts' not in order_columns:
        c.execute('ALTER TABLE vip_orders ADD COLUMN notification_attempts INTEGER DEFAULT 0')
    now=_now()
    c.execute("UPDATE vip_orders SET notification_sent_at=paid_at WHERE status='paid' AND paid_at IS NOT NULL AND paid_at<? AND notification_sent_at IS NULL",(now-86400,))
    for code in PLANS:
        p=plan_info(code)
        c.execute('INSERT OR REPLACE INTO vip_plans(id,name,days,price,monthly_quota,enabled,updated_at) VALUES(?,?,?,?,?,1,?)',(code,p['name'],p['days'],p['price'],p['quota'],now))
    c.commit(); c.close()
    _BILLING_DB_READY = True

def get_subscription(chat_id):
    init_db(); c=learner.db(); row=c.execute('SELECT s.*,p.name,p.monthly_quota,p.price FROM vip_subscriptions s JOIN vip_plans p ON p.id=s.plan_id WHERE s.chat_id=?',(chat_id,)).fetchone(); c.close()
    if not row:return None
    d=dict(row)
    if d['expires_at']<=_now() and d['status']=='active':
        c=learner.db(); c.execute("UPDATE vip_subscriptions SET status='expired',updated_at=? WHERE chat_id=?",(_now(),chat_id)); c.commit(); c.close(); d['status']='expired'
    return d

def quota_status(chat_id):
    sub=get_subscription(chat_id); period=_month_key(); c=learner.db(); row=c.execute('SELECT used FROM ai_usage WHERE chat_id=? AND period=?',(chat_id,period)).fetchone(); c.close(); used=int(row['used']) if row else 0
    if sub and sub['status']=='active' and sub['expires_at']>_now(): limit=int(sub['monthly_quota'])
    else: limit=_env_int('FREE_AI_QUOTA',20)
    return {'used':used,'limit':limit,'remaining':max(0,limit-used),'period':period,'vip':bool(sub and sub['status']=='active' and sub['expires_at']>_now()),'subscription':sub}

def consume_ai(chat_id, units=1):
    if not chat_id:return True
    init_db(); st=quota_status(chat_id)
    if st['remaining']<units: raise RuntimeError('AI_QUOTA_EXCEEDED')
    c=learner.db(); now=_now(); c.execute('INSERT INTO ai_usage(chat_id,period,used,updated_at) VALUES(?,?,?,?) ON CONFLICT(chat_id,period) DO UPDATE SET used=used+excluded.used,updated_at=excluded.updated_at',(chat_id,st['period'],units,now)); c.commit(); c.close(); return True

def _order_from_row(row):
    if not row: return None
    d=dict(row)
    try: d['payment_data']=json.loads(d.get('metadata_json') or '{}')
    except Exception: d['payment_data']={}
    return d

def create_order(chat_id,plan_id,bot_id=0):
    init_db(); p=plan_info(plan_id); now=_now(); c=learner.db()
    try:
        c.execute('BEGIN IMMEDIATE')
        row=c.execute("SELECT o.*,p.name,p.days,p.monthly_quota,p.price FROM vip_orders o JOIN vip_plans p ON p.id=o.plan_id WHERE o.chat_id=? AND o.plan_id=? AND o.status='pending' ORDER BY o.created_at DESC LIMIT 1",(chat_id,plan_id)).fetchone()
        if row:
            c.commit(); return _order_from_row(row)
        code=_order_code()
        cur=c.execute('INSERT INTO vip_orders(order_code,chat_id,bot_id,plan_id,amount,status,created_at,metadata_json) VALUES(?,?,?,?,?,?,?,?)',(code,chat_id,bot_id,plan_id,p['price'],'pending',now,'{}'))
        oid=cur.lastrowid; c.commit()
        return {'id':oid,'order_code':code,'chat_id':chat_id,'bot_id':bot_id,**p,'status':'pending','created_at':now,'payment_data':{}}
    except Exception:
        c.rollback(); raise
    finally:
        c.close()

def pending_order(chat_id, plan_id=None):
    init_db(); c=learner.db()
    if plan_id:
        r=c.execute("SELECT o.*,p.name,p.days,p.monthly_quota,p.price FROM vip_orders o JOIN vip_plans p ON p.id=o.plan_id WHERE o.chat_id=? AND o.plan_id=? AND o.status='pending' ORDER BY o.created_at DESC LIMIT 1",(chat_id,str(plan_id))).fetchone()
    else:
        r=c.execute("SELECT o.*,p.name,p.days,p.monthly_quota,p.price FROM vip_orders o JOIN vip_plans p ON p.id=o.plan_id WHERE o.chat_id=? AND o.status='pending' ORDER BY o.created_at DESC LIMIT 1",(chat_id,)).fetchone()
    c.close(); return _order_from_row(r)

def pending_orders(chat_id):
    init_db(); c=learner.db()
    rows=c.execute("SELECT o.*,p.name,p.days,p.monthly_quota,p.price FROM vip_orders o JOIN vip_plans p ON p.id=o.plan_id WHERE o.chat_id=? AND o.status='pending' ORDER BY o.created_at DESC, o.id DESC",(chat_id,)).fetchall()
    c.close()
    return [_order_from_row(r) for r in rows]

def pending_order_by_code(chat_id, order_code):
    init_db(); c=learner.db()
    r=c.execute("SELECT o.*,p.name,p.days,p.monthly_quota,p.price FROM vip_orders o JOIN vip_plans p ON p.id=o.plan_id WHERE o.chat_id=? AND o.order_code=? AND o.status='pending' LIMIT 1",(chat_id,str(order_code))).fetchone()
    c.close(); return _order_from_row(r)

def mark_order_stale(order_code, reason=''):
    init_db(); c=learner.db()
    try:
        meta={}
        row=c.execute("SELECT metadata_json FROM vip_orders WHERE order_code=? AND status='pending'",(str(order_code),)).fetchone()
        if not row:
            return False
        try: meta=json.loads(row['metadata_json'] or '{}')
        except Exception: meta={}
        if reason:
            meta['payos_stale_reason']=str(reason)
        meta['payos_stale_at']=_now()
        cur=c.execute("UPDATE vip_orders SET status='stale',metadata_json=? WHERE order_code=? AND status='pending'",(json.dumps(meta,ensure_ascii=False,separators=(',',':')),str(order_code)))
        changed=cur.rowcount > 0
        c.commit()
        return changed
    finally:
        c.close()

def _emv_fields(payload):
    value=str(payload or '').strip()
    fields={}
    pos=0
    while pos + 4 <= len(value):
        tag=value[pos:pos+2]
        length_text=value[pos+2:pos+4]
        if not length_text.isdigit():
            break
        length=int(length_text)
        pos += 4
        if pos + length > len(value):
            break
        fields[tag]=value[pos:pos+length]
        pos += length
    return fields


def extract_payos_transfer_description(payos_data):
    if not isinstance(payos_data, dict):
        return ''
    description=str(payos_data.get('description') or '').strip()
    if description:
        return description
    qr_code=str(payos_data.get('qrCode') or '').strip()
    if not qr_code:
        return ''
    top=_emv_fields(qr_code)
    additional=_emv_fields(top.get('62') or '')
    return str(additional.get('08') or '').strip()


def get_payos_transfer_description(order_code, payos_data=None):
    init_db()
    c=learner.db()
    try:
        c.execute('BEGIN IMMEDIATE')
        row=c.execute("SELECT metadata_json FROM vip_orders WHERE order_code=? AND status='pending'",(str(order_code),)).fetchone()
        if not row:
            raise RuntimeError('VIP_ORDER_NOT_PENDING_FOR_PAYOS_DESCRIPTION')
        try:
            meta=json.loads(row['metadata_json'] or '{}')
        except Exception:
            meta={}
        description=extract_payos_transfer_description(payos_data or meta.get('payos') or {})
        if not description:
            description=str(meta.get('payos_transfer_description') or '').strip()
        if description:
            meta['payos_transfer_description']=description
            c.execute("UPDATE vip_orders SET metadata_json=? WHERE order_code=? AND status='pending'",(json.dumps(meta,ensure_ascii=False,separators=(',',':')),str(order_code)))
        c.commit()
        return description
    except Exception:
        c.rollback()
        raise
    finally:
        c.close()

def save_payment_data(order_code, data):
    init_db(); c=learner.db(); row=c.execute("SELECT metadata_json FROM vip_orders WHERE order_code=? AND status='pending'",(str(order_code),)).fetchone()
    if not row: c.close(); return False
    meta={}
    try: meta=json.loads(row['metadata_json'] or '{}')
    except Exception: pass
    meta['payos']=data or {}
    c.execute("UPDATE vip_orders SET metadata_json=? WHERE order_code=? AND status='pending'",(json.dumps(meta,ensure_ascii=False,separators=(',',':')),str(order_code)))
    c.commit(); c.close(); return True

def activate_order(order_code, amount, provider_txid, description='', bank_code='', transaction_time='', raw_payload=None, provider='payos'):
    init_db(); c=learner.db(); now=_now()
    try:
        c.execute('BEGIN IMMEDIATE')
        row=c.execute("SELECT o.*,p.days,p.name,p.monthly_quota FROM vip_orders o JOIN vip_plans p ON p.id=o.plan_id WHERE o.order_code=?",(str(order_code),)).fetchone()
        if not row:
            c.rollback()
            return {'status':'unknown_order','order_code':str(order_code)}
        if row['status']=='paid':
            sub=c.execute('SELECT expires_at FROM vip_subscriptions WHERE chat_id=?',(row['chat_id'],)).fetchone()
            c.commit()
            return {
                'status':'already_paid','chat_id':row['chat_id'],'bot_id':row['bot_id'],
                'plan_id':row['plan_id'],'plan_name':row['name'],'expires_at':float(sub['expires_at']) if sub else float(row['expires_at'] or now),
                'order_code':str(order_code),'amount':int(row['amount']),
            }
        if row['status']!='pending':
            c.rollback()
            return {'status':'order_not_pending','order_code':str(order_code),'order_status':row['status']}
        if int(amount or 0)!=int(row['amount']):
            c.rollback()
            return {'status':'amount_mismatch','expected':row['amount'],'received':amount,'order_code':str(order_code)}
        tx=provider_txid or ('NOID-'+uuid.uuid4().hex)
        try:
            c.execute('INSERT INTO payment_transactions(provider,provider_transaction_id,order_code,chat_id,amount,description,bank_code,transaction_time,raw_payload,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',(provider,str(tx),str(order_code),row['chat_id'],amount,description,bank_code,transaction_time,json.dumps(raw_payload or {},ensure_ascii=False),now))
        except sqlite3.IntegrityError:
            c.rollback()
            return {'status':'duplicate','order_code':str(order_code)}

        old=c.execute("SELECT * FROM vip_subscriptions WHERE chat_id=?",(row['chat_id'],)).fetchone()
        old_is_active=bool(old and old['status']=='active' and float(old['expires_at'])>now)
        base=max(now,float(old['expires_at'])) if old_is_active else now
        subscription_started=float(old['started_at']) if old_is_active else now
        expires=base + int(row['days'])*86400
        c.execute("UPDATE vip_orders SET status='paid',paid_at=?,expires_at=? WHERE id=?",(now,expires,row['id']))
        c.execute("INSERT INTO vip_subscriptions(chat_id,plan_id,status,started_at,expires_at,updated_at,source_order_id) VALUES(?,?,?,?,?,?,?) ON CONFLICT(chat_id) DO UPDATE SET plan_id=excluded.plan_id,status='active',started_at=excluded.started_at,expires_at=excluded.expires_at,updated_at=excluded.updated_at,source_order_id=excluded.source_order_id",(row['chat_id'],row['plan_id'],'active',subscription_started,expires,now,row['id']))
        c.commit()
        return {'status':'paid','chat_id':row['chat_id'],'bot_id':row['bot_id'],'plan_id':row['plan_id'],'plan_name':row['name'],'expires_at':expires,'order_code':str(order_code),'amount':int(amount),'added_days':int(row['days']),'stacked':old_is_active}
    except Exception:
        c.rollback()
        raise
    finally:
        c.close()


def claim_payment_notification(order_code, retry_after=120):
    init_db(); c=learner.db(); now=_now()
    try:
        c.execute('BEGIN IMMEDIATE')
        row=c.execute("SELECT o.*,p.name AS plan_name FROM vip_orders o JOIN vip_plans p ON p.id=o.plan_id WHERE o.order_code=? AND o.status='paid'",(str(order_code),)).fetchone()
        if not row or row['notification_sent_at'] is not None:
            c.rollback(); return None
        attempted=row['notification_attempt_at']
        if attempted is not None and now-float(attempted)<float(retry_after):
            c.rollback(); return None
        c.execute('UPDATE vip_orders SET notification_attempt_at=?,notification_attempts=COALESCE(notification_attempts,0)+1 WHERE id=? AND notification_sent_at IS NULL',(now,row['id']))
        c.commit()
        try:
            meta=json.loads(row['metadata_json'] or '{}')
            if not isinstance(meta,dict): meta={}
        except (TypeError,ValueError):
            meta={}
        added=int(meta.get('days') or PLANS.get(str(row['plan_id']),{}).get('days',0))
        return {'order_code':str(row['order_code']),'chat_id':int(row['chat_id']),'bot_id':int(row['bot_id'] or 0),'plan_name':str(row['plan_name']),'amount':int(row['amount']),'expires_at':float(row['expires_at'] or now),'added_days':added,
                'source':str(meta.get('source') or 'payment'),'renewed':bool(meta.get('renewed')),'previous_expires_at':meta.get('previous_expires_at')}
    except Exception:
        c.rollback(); raise
    finally:
        c.close()


def mark_payment_notification_sent(order_code):
    init_db(); c=learner.db()
    try:
        cur=c.execute("UPDATE vip_orders SET notification_sent_at=?,notification_attempt_at=? WHERE order_code=? AND status='paid' AND notification_sent_at IS NULL",(_now(),_now(),str(order_code)))
        c.commit(); return cur.rowcount>0
    finally:
        c.close()


def release_payment_notification(order_code):
    init_db(); c=learner.db()
    try:
        cur=c.execute("UPDATE vip_orders SET notification_attempt_at=NULL WHERE order_code=? AND status='paid' AND notification_sent_at IS NULL",(str(order_code),))
        c.commit(); return cur.rowcount>0
    finally:
        c.close()


MAX_NOTIFICATION_ATTEMPTS=60

def pending_payment_notifications(limit=50, retry_after=120):
    init_db(); c=learner.db(); now=_now()
    try:
        rows=c.execute("SELECT order_code FROM vip_orders WHERE status='paid' AND notification_sent_at IS NULL AND (notification_attempt_at IS NULL OR notification_attempt_at<=?) AND COALESCE(notification_attempts,0)<? ORDER BY paid_at ASC LIMIT ?",(now-float(retry_after),MAX_NOTIFICATION_ATTEMPTS,max(1,int(limit)))).fetchall()
        return [str(r['order_code']) for r in rows]
    finally:
        c.close()

def grant_vip(chat_id, plan_id='1m', days=None, granted_by=None, bot_id=0):
    init_db()
    chat_id=int(chat_id)
    plan_id=str(plan_id or '1m').lower().strip()
    if plan_id not in PLANS:
        raise ValueError('INVALID_VIP_PLAN')
    p=plan_info(plan_id)
    grant_days=int(days if days is not None else p['days'])
    if grant_days <= 0:
        raise ValueError('INVALID_VIP_DAYS')
    now=_now()
    c=learner.db()
    try:
        c.execute('BEGIN IMMEDIATE')
        old=c.execute('SELECT * FROM vip_subscriptions WHERE chat_id=?',(chat_id,)).fetchone()
        renewed=bool(old and old['status']=='active' and float(old['expires_at'])>now)
        base=max(now,float(old['expires_at'])) if renewed else now
        expires=base + grant_days*86400
        code='MANUAL'+str(int(now*1000))[-10:]+str(uuid.uuid4().int % 1000).zfill(3)
        metadata={'source':'manual_admin','granted_by':int(granted_by) if granted_by is not None else None,'days':grant_days,
                  'renewed':renewed,'previous_expires_at':float(old['expires_at']) if renewed else None}
        cur=c.execute('INSERT INTO vip_orders(order_code,chat_id,bot_id,plan_id,amount,status,created_at,paid_at,expires_at,metadata_json) VALUES(?,?,?,?,?,?,?,?,?,?)',(code,chat_id,int(bot_id or 0),plan_id,0,'paid',now,now,expires,json.dumps(metadata,ensure_ascii=False,separators=(',',':'))))
        order_id=cur.lastrowid
        c.execute("INSERT INTO vip_subscriptions(chat_id,plan_id,status,started_at,expires_at,updated_at,source_order_id) VALUES(?,?,?,?,?,?,?) ON CONFLICT(chat_id) DO UPDATE SET plan_id=excluded.plan_id,status='active',expires_at=excluded.expires_at,updated_at=excluded.updated_at,source_order_id=excluded.source_order_id",(chat_id,plan_id,'active',base,expires,now,order_id))
        c.commit()
        return {'chat_id':chat_id,'plan_id':plan_id,'plan_name':p['name'],'days':grant_days,'expires_at':expires,'order_code':code,'quota':p['quota'],'extended_from':base,
                'renewed':renewed,'previous_expires_at':float(old['expires_at']) if renewed else None}
    except Exception:
        c.rollback()
        raise
    finally:
        c.close()

def revoke_vip(chat_id):
    init_db()
    chat_id=int(chat_id)
    now=_now()
    c=learner.db()
    try:
        cur=c.execute("UPDATE vip_subscriptions SET status='revoked',expires_at=?,updated_at=? WHERE chat_id=?",(now,now,chat_id))
        changed=cur.rowcount > 0
        c.commit()
        return changed
    finally:
        c.close()

def extract_order_code(text):
    m=re.search(r'VIP([0-9]{8,20})',re.sub(r'[^0-9A-Z]','',(text or '').upper()))
    return m.group(1) if m else None

def format_money(v): return f'{int(v):,}'.replace(',','.')+'đ'

def reserve_ai(chat_id, units=1):
    if not chat_id:return None
    init_db(); period=_month_key(); c=learner.db(); now=_now();
    sub=get_subscription(chat_id)
    limit=int(sub['monthly_quota']) if sub and sub['status']=='active' and sub['expires_at']>now else _env_int('FREE_AI_QUOTA',20)
    c.execute('INSERT INTO ai_usage(chat_id,period,used,updated_at) VALUES(?,?,0,?) ON CONFLICT(chat_id,period) DO NOTHING',(chat_id,period,now))
    cur=c.execute('UPDATE ai_usage SET used=used+?,updated_at=? WHERE chat_id=? AND period=? AND used+?<=?',(units,now,chat_id,period,units,limit))
    ok=cur.rowcount==1; c.commit(); c.close()
    if not ok: raise RuntimeError('AI_QUOTA_EXCEEDED')
    return (chat_id,period,units)

def refund_ai(reservation):
    if not reservation:return
    chat_id,period,units=reservation; init_db(); c=learner.db(); c.execute('UPDATE ai_usage SET used=MAX(0,used-?),updated_at=? WHERE chat_id=? AND period=?',(units,_now(),chat_id,period)); c.commit(); c.close()

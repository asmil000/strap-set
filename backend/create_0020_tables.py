import getpass, re, glob, psycopg2

pw = getpass.getpass("postgres password: ")
conn = psycopg2.connect(host="localhost", port=5432, dbname="strapset_db", user="postgres", password=pw)
conn.autocommit = True
cur = conn.cursor()

f = glob.glob("accounts/migrations/0020_*.py")[0]
txt = open(f, encoding="utf-8").read()

models = re.findall(r"name='([A-Z][A-Za-z0-9_]*)'", txt)
for m in models:
    tbl = f"accounts_{m.lower()}"
    cur.execute(f"""
        CREATE TABLE IF NOT EXISTS public.{tbl} (
            id BIGSERIAL PRIMARY KEY
        );
        ALTER TABLE public.{tbl} OWNER TO strapset_user;
    """)

cur.execute("SELECT tablename FROM pg_tables WHERE schemaname='public'")
for (t,) in cur.fetchall():
    cur.execute(f'ALTER TABLE public."{t}" OWNER TO strapset_user;')

cur.execute("SELECT sequencename FROM pg_sequences WHERE schemaname='public'")
for (s,) in cur.fetchall():
    cur.execute(f'ALTER SEQUENCE public."{s}" OWNER TO strapset_user;')

cur.close()
conn.close()
print("BASE TABLES CREATED & OWNED BY strapset_user!")

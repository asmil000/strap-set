import getpass, psycopg2

pw = getpass.getpass("postgres password: ")
conn = psycopg2.connect(host="localhost", port=5432, dbname="strapset_db", user="postgres", password=pw)
conn.autocommit = True
cur = conn.cursor()

cur.execute("SELECT tablename FROM pg_tables WHERE schemaname='public'")
for (t,) in cur.fetchall():
    cur.execute(f'ALTER TABLE public."{t}" OWNER TO strapset_user;')

cur.execute("SELECT sequencename FROM pg_sequences WHERE schemaname='public'")
for (s,) in cur.fetchall():
    cur.execute(f'ALTER SEQUENCE public."{s}" OWNER TO strapset_user;')

cur.execute("ALTER DATABASE strapset_db OWNER TO strapset_user;")
cur.close()
conn.close()
print("OWNERSHIP UPDATED!")

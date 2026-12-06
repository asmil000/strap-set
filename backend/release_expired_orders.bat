@echo off
cd /d "C:\Users\asmil\OneDrive\Desktop\MY-ECOMMERCE\backend"

"C:\Users\asmil\OneDrive\Desktop\MY-ECOMMERCE\backend\venv313\Scripts\python.exe" manage.py release_expired_orders >> release_orders_log.txt 2>&1
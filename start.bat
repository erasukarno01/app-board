1: @echo off
2: echo Starting Central Dashboard...
3: echo.
4: 
5: :: Start source servers
6: echo [1/5] Starting Delivery System backend...
7: start "Delivery" cmd /c "cd C:\Delivery_System && npm start"
8: timeout /t 3 > nul
9: 
10: echo [2/5] Starting OEE Monitoring...
11: start "OEE" cmd /c "cd C:\oee-monitoring-system && node server.cjs"
12: timeout /t 2 > nul
13: 
14: echo [3/5] Starting Stock FG...
15: start "StockFG" cmd /c "cd C:\Stock-FG && npm start"
16: timeout /t 3 > nul
17: 
18: :: Start aggregator
19: echo [4/5] Starting Data Aggregator...
20: start "Aggregator" cmd /c "cd C:\central-dashboard && node server/index.js"
21: timeout /t 3 > nul
22: 
23: :: Start frontend
24: echo [5/5] Starting Frontend...
25: cd C:\central-dashboard
26: call npm run dev
27: 
28: echo.
29: echo All servers started! Open http://localhost:5173 in your browser.
30: pause

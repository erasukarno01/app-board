@echo off
echo Starting Central Dashboard...
echo.

:: Start source servers
echo [1/5] Starting Delivery System backend...
start "Delivery" cmd /c "cd C:\Delivery_System && npm start"
timeout /t 3 > nul

echo [2/5] Starting OEE Monitoring...
start "OEE" cmd /c "cd C:\oee-monitoring-system && node server.cjs"
timeout /t 2 > nul

echo [3/5] Starting Stock FG...
start "StockFG" cmd /c "cd C:\Stock-FG && npm start"
timeout /t 3 > nul

:: Start aggregator
echo [4/5] Starting Data Aggregator...
start "Aggregator" cmd /c "cd C:\central-dashboard && node server/index.js"
timeout /t 3 > nul

:: Start frontend
echo [5/5] Starting Frontend...
cd C:\central-dashboard
call npm run dev

echo.
echo All servers started! Open http://localhost:5173 in your browser.
pause

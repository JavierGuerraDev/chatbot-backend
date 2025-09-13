@echo off
cd C:\Users\HP\desktop\chatbot-backend
pm2 start index.js --name chatbot-backend
pm2 save
echo Backend iniciado correctamente.
pause
$root = "D:\carenav-ai-verify"

# 1) Hardhat node
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd $root; npx hardhat node"

# 2) Deploy contract (wait a moment for node)
Start-Sleep -Seconds 5
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd $root; npx hardhat run scripts/deploy.js --network localhost"

# 3) Blockchain Flask backend (port 5001)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd $root; call .venv\Scripts\activate; set PORT=5001; python backend\flask_app_example.py"

# 4) NLP/DB backend (Shakti) on 5002
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd $root\Shakti-CarNAV-AI; call .venv\Scripts\activate; set PORT=5002; python app.py --api"

# 5) Frontend dev server
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd $root; npm run frontend:dev"

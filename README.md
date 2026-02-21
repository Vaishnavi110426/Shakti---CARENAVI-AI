# CareNavi AI - Blockchain MVP (Hardhat + Solidity + Flask/web3.py)

This module provides a minimal blockchain layer for CareNavi AI.
It stores and verifies report hashes only (no PII, no medical data on-chain).

## 1) Project Structure

```text
.
|- contracts/
|  |- ReportRegistry.sol
|- scripts/
|  |- deploy.js
|  |- harness.js
|- test/
|  |- ReportRegistry.test.js
|- backend/
|  |- web3_integration_example.py
|  |- flask_app_example.py
|- .env.example
|- hardhat.config.js
|- package.json
```

## 2) Contract Summary

- `storeReportHash(uint256 reportId, bytes32 hash) -> bool`
- `verifyReportHash(uint256 reportId, bytes32 hash) -> bool`
- Event: `ReportStored(uint256 reportId, bytes32 hash, address uploader, uint256 timestamp)`

Report data schema:

```solidity
struct Report {
    bytes32 hash;
    address uploader;
    uint256 timestamp;
}
```

## 3) Setup

```bash
npm install
cp .env.example .env
```

## 4) Local Deployment

Terminal 1:

```bash
npx hardhat node
```

Terminal 2:

```bash
npx hardhat run scripts/deploy.js --network localhost
```

## 5) Run Unit Tests

```bash
npx hardhat test
```

## 6) ABI + Address for Backend

After deploy, artifact ABI is at:

- `artifacts/contracts/ReportRegistry.sol/ReportRegistry.json`

Deployment script also writes:

- `backend/contract_meta.json`

`contract_meta.json` contains:

- `contractAddress`
- `network`
- `abi`

Use this file directly in Flask/backend integration.

## 7) Flask/web3.py Integration

See:

- `backend/web3_integration_example.py`
- `backend/flask_app_example.py`

It shows:

- `Web3(Web3.HTTPProvider(HARDHAT_RPC_URL))`
- Transaction flow for `storeReportHash`
- Call flow for `verifyReportHash`
- Receipt parsing and capturing `tx_hash`
- Example Flask endpoints:
  - `POST /api/blockchain/store`
  - `GET /api/blockchain/verify`
  - `GET /api/blockchain/audit`

## 8) Security Notes (MVP)

- Store hash-only, never medical content or PII on-chain.
- Blockchain data is immutable; mistakes cannot be edited in place.
- Each write has gas cost; budget for expected transaction volume.
- Open access for MVP is simple but allows anyone to write hashes.
  - Tradeoff: faster hackathon delivery vs. weaker trust controls.
  - Production option: add role-based access control or allowlist.

## 9) Troubleshooting

- Transaction fails:
  - Check `HARDHAT_RPC_URL` (default: `http://127.0.0.1:8545`)
  - Ensure local node is running (`npx hardhat node`)
  - Verify sender account has ETH on local chain
  - Confirm `CHAIN_ID` and network match
  - If custom gas used, increase gas/gasPrice limits
- `invalid sender` / signing issue:
  - Confirm `PRIVATE_KEY` format (`0x...`)
  - Ensure key corresponds to funded local account
- Contract call errors:
  - Verify deployed address and ABI version match

## 10) Why Blockchain (PPT Slide Wording)

Use this exact paragraph:

> We use blockchain to create an immutable proof trail for medical report integrity without exposing private data. CareNavi AI stores only cryptographic hashes on-chain, so patient information remains off-chain and private, while any stakeholder can independently verify that a report has not been tampered with.

## 11) Local Harness Script

```bash
npx hardhat run scripts/harness.js
```

This deploys locally, stores one fake report hash, verifies it, and prints result.

## 12) Backend Integration Checklist

- ABI path:
  - `artifacts/contracts/ReportRegistry.sol/ReportRegistry.json`
  - or `backend/contract_meta.json`
- Required env vars:
  - `HARDHAT_RPC_URL`
  - `PRIVATE_KEY`
  - `REPORT_REGISTRY_ADDRESS` (optional; if omitted, backend uses `backend/contract_meta.json`)
  - `CHAIN_ID` (optional, default localhost `31337`)
  - `MONGO_URI` (optional, default `mongodb://127.0.0.1:27017/`)
  - `MONGO_DB` (optional, default `CARENAVIAI`)
  - `MONGO_BLOCKCHAIN_COLLECTION` (optional, default `blockchain_audit`)
- Expected returns:
  - `storeReportHash(...)` returns `true` on success (tx receipt `status == 1`)
  - `verifyReportHash(...)` returns `true` for exact match, otherwise `false`
  - Backend `/api/blockchain/store` includes `audit_action` = `inserted` or `updated`
- Expected error cases:
  - `reportId` not stored yet => verify returns `false`
  - bad RPC / wrong address / wrong ABI => call or tx failure
  - insufficient funds / signing errors => transaction rejected

Database note:
- Blockchain audit records are stored in MongoDB (`MONGO_DB.MONGO_BLOCKCHAIN_COLLECTION`).
- Duplicate records are prevented using an upsert key:
  - (`report_id`, `report_hash`, `chain_id`, `contract_address`)
- If you move to SQL/NoSQL later, keep the same fields (`report_id`, `report_hash`, `tx_hash`, `status`, `block_number`, `gas_used`, `chain_id`, `contract_address`, `created_at`).

## 13) Frontend (Local)

Frontend files:

- `frontend/src/app/pages/*.tsx`
- `frontend/src/app/routes.ts`
- `frontend/src/styles/*.css`
- `frontend/vite.config.ts`

Endpoints used:

- `POST /api/triage` (NLP + DB backend from `Shakti-CarNAV-AI`)
- `POST /api/blockchain/store`
- `GET /api/blockchain/verify`
- `GET /api/blockchain/audit`

Frontend env vars (`frontend/.env`):

```bash
VITE_TRIAGE_API_BASE_URL=http://127.0.0.1:5000
VITE_BLOCKCHAIN_API_BASE_URL=http://127.0.0.1:5001
VITE_PUBLIC_APP_URL=http://127.0.0.1:5500
```

Run order (6 terminals):

1. MongoDB
```bash
mongod --dbpath <your-db-path>
```

2. Blockchain node
```bash
npx hardhat node
```

3. Deploy contract
```bash
npx hardhat run scripts/deploy.js --network localhost
```

4. Blockchain Flask backend (this repo, port `5001`)
```bash
set PORT=5001
python backend/flask_app_example.py
```

5. NLP + DB backend (`Shakti-CarNAV-AI`, port `5000`)
```bash
cd Shakti-CarNAV-AI
.\.venv\Scripts\activate
python app.py --api
```

6. Serve frontend
```bash
npm run frontend:install
npm run frontend:dev
```

Open:

- `http://127.0.0.1:5500`
# Shakti---CARENAVI-AI

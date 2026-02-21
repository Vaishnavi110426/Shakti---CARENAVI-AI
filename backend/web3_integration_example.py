import json
import os
from typing import Tuple

from web3 import Web3
from eth_account import Account


DEFAULT_HARDHAT_RPC_URL = "http://127.0.0.1:8545"
DEFAULT_CHAIN_ID = 31337
DEFAULT_CONTRACT_META_PATH = "backend/contract_meta.json"
DEFAULT_LOCAL_DEV_PRIVATE_KEY = (
    "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
)


def load_contract_meta() -> Tuple[str, list]:
    report_registry_address = os.getenv("REPORT_REGISTRY_ADDRESS", "")
    contract_meta_path = os.getenv("CONTRACT_META_PATH", DEFAULT_CONTRACT_META_PATH)

    if report_registry_address and Web3.is_address(report_registry_address):
        with open("artifacts/contracts/ReportRegistry.sol/ReportRegistry.json", "r", encoding="utf-8") as f:
            artifact = json.load(f)
        return report_registry_address, artifact["abi"]

    with open(contract_meta_path, "r", encoding="utf-8") as f:
        meta = json.load(f)
    return meta["contractAddress"], meta["abi"]


def get_contract():
    hardhat_rpc_url = os.getenv("HARDHAT_RPC_URL", DEFAULT_HARDHAT_RPC_URL)
    w3 = Web3(Web3.HTTPProvider(hardhat_rpc_url))
    if not w3.is_connected():
        raise RuntimeError(f"Cannot connect to RPC at {hardhat_rpc_url}")

    contract_address, abi = load_contract_meta()
    checksum_address = Web3.to_checksum_address(contract_address)
    if len(w3.eth.get_code(checksum_address)) == 0:
        raise RuntimeError(
            f"No contract bytecode found at REPORT_REGISTRY_ADDRESS={checksum_address}. "
            "Deploy contract and set the correct address."
        )

    contract = w3.eth.contract(
        address=checksum_address,
        abi=abi,
    )
    return w3, contract


def _resolve_private_key(chain_id: int) -> tuple[str, str]:
    private_key = os.getenv("PRIVATE_KEY", "").strip()
    if private_key:
        return private_key, "env"

    allow_default_local_key = os.getenv(
        "ALLOW_DEFAULT_LOCAL_PRIVATE_KEY", "true"
    ).lower() in {"1", "true", "yes"}
    if allow_default_local_key and chain_id == DEFAULT_CHAIN_ID:
        return DEFAULT_LOCAL_DEV_PRIVATE_KEY, "hardhat_default"

    raise RuntimeError(
        "Missing PRIVATE_KEY env var. Set PRIVATE_KEY or enable "
        "ALLOW_DEFAULT_LOCAL_PRIVATE_KEY for local chain 31337."
    )


def store_report_hash(report_id: int, report_hash_hex: str) -> dict:
    w3, contract = get_contract()
    chain_id = int(os.getenv("CHAIN_ID", str(DEFAULT_CHAIN_ID)))
    private_key, signer_source = _resolve_private_key(chain_id)

    account = Account.from_key(private_key)
    nonce = w3.eth.get_transaction_count(account.address)

    tx = contract.functions.storeReportHash(
        report_id,
        report_hash_hex,
    ).build_transaction(
        {
            "from": account.address,
            "nonce": nonce,
            "chainId": chain_id,
            "gas": 200000,
            "gasPrice": w3.eth.gas_price,
        }
    )

    signed = account.sign_transaction(tx)
    # eth-account field name differs across versions:
    # - newer: raw_transaction
    # - older: rawTransaction
    raw_tx = getattr(signed, "raw_transaction", None) or getattr(
        signed, "rawTransaction", None
    )
    if raw_tx is None:
        raise AttributeError("SignedTransaction has no raw tx payload")

    tx_hash = w3.eth.send_raw_transaction(raw_tx)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash)

    # Persist tx hash in your DB table for audit trail.
    # Example DB payload:
    # db.save_onchain_tx(report_id=report_id, tx_hash=tx_hash.hex(), status=receipt.status)
    return {
        "tx_hash": tx_hash.hex(),
        "status": receipt.status,
        "block_number": receipt.blockNumber,
        "gas_used": receipt.gasUsed,
        "signer_source": signer_source,
    }


def verify_report_hash(report_id: int, report_hash_hex: str) -> bool:
    _, contract = get_contract()
    return contract.functions.verifyReportHash(report_id, report_hash_hex).call()


if __name__ == "__main__":
    # Fake report hash: keccak256("fake-report")
    fake_hash = "0x3d7736304175fe31f139f7c3f7b4fbc45177ecde7de5069e5f2db7c8f8278a61"

    result = store_report_hash(101, fake_hash)
    print("Store result:", result)

    is_valid = verify_report_hash(101, fake_hash)
    print("Verify result:", is_valid)

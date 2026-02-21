require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

const { HARDHAT_RPC_URL, PRIVATE_KEY } = process.env;
const DEFAULT_LOCAL_PRIVATE_KEY =
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const isValidPrivateKey = (key) => /^0x[0-9a-fA-F]{64}$/.test(key || "");
const resolvedPrivateKey = isValidPrivateKey(PRIVATE_KEY)
  ? PRIVATE_KEY
  : DEFAULT_LOCAL_PRIVATE_KEY;

module.exports = {
  solidity: "0.8.20",
  networks: {
    localhost: {
      url: HARDHAT_RPC_URL || "http://127.0.0.1:8545",
      accounts: [resolvedPrivateKey],
    },
  },
};

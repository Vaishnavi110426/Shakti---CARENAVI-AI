const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function main() {
  const ReportRegistry = await hre.ethers.getContractFactory("ReportRegistry");
  const reportRegistry = await ReportRegistry.deploy();
  await reportRegistry.waitForDeployment();

  const address = await reportRegistry.getAddress();
  const network = await hre.ethers.provider.getNetwork();

  console.log("ReportRegistry deployed to:", address);
  console.log("Network chainId:", network.chainId.toString());

  const artifactPath = path.join(
    __dirname,
    "..",
    "artifacts",
    "contracts",
    "ReportRegistry.sol",
    "ReportRegistry.json"
  );
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));

  const meta = {
    contractAddress: address,
    network: {
      name: hre.network.name,
      chainId: network.chainId.toString(),
    },
    abi: artifact.abi,
  };

  const outputPath = path.join(__dirname, "..", "backend", "contract_meta.json");
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(meta, null, 2));
  console.log("Wrote backend metadata:", outputPath);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

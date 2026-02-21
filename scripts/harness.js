const hre = require("hardhat");

async function main() {
  const Factory = await hre.ethers.getContractFactory("ReportRegistry");
  const contract = await Factory.deploy();
  await contract.waitForDeployment();
  const address = await contract.getAddress();

  const reportId = 1001;
  const reportHash = hre.ethers.keccak256(
    hre.ethers.toUtf8Bytes("fake-report-for-harness")
  );

  console.log("Contract:", address);
  console.log("Storing hash:", reportHash, "for reportId:", reportId);

  const tx = await contract.storeReportHash(reportId, reportHash);
  const receipt = await tx.wait();
  console.log("Tx hash:", receipt.hash);
  console.log("Tx status:", receipt.status);

  const verified = await contract.verifyReportHash(reportId, reportHash);
  console.log("Verified:", verified);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

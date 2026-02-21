const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ReportRegistry", function () {
  async function deployFixture() {
    const [owner, other] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("ReportRegistry");
    const contract = await Factory.deploy();
    await contract.waitForDeployment();
    return { contract, owner, other };
  }

  it("stores hash, emits event, and saves data correctly", async function () {
    const { contract, owner } = await deployFixture();
    const reportId = 1;
    const hash = ethers.keccak256(ethers.toUtf8Bytes("fake-report-content"));

    const tx = await contract.storeReportHash(reportId, hash);
    const receipt = await tx.wait();

    const block = await ethers.provider.getBlock(receipt.blockNumber);
    const saved = await contract.reports(reportId);

    const event = receipt.logs
      .map((log) => {
        try {
          return contract.interface.parseLog(log);
        } catch {
          return null;
        }
      })
      .find((parsed) => parsed && parsed.name === "ReportStored");

    expect(event).to.not.equal(undefined);
    expect(event.args.reportId).to.equal(reportId);
    expect(event.args.hash).to.equal(hash);
    expect(event.args.uploader).to.equal(owner.address);
    expect(event.args.timestamp).to.equal(saved.timestamp);

    expect(saved.hash).to.equal(hash);
    expect(saved.uploader).to.equal(owner.address);
    expect(saved.timestamp).to.equal(block.timestamp);
  });

  it("verifyReportHash returns true for correct hash", async function () {
    const { contract } = await deployFixture();
    const reportId = 2;
    const hash = ethers.keccak256(ethers.toUtf8Bytes("report-2"));

    await contract.storeReportHash(reportId, hash);
    const isValid = await contract.verifyReportHash(reportId, hash);
    expect(isValid).to.equal(true);
  });

  it("verifyReportHash returns false for incorrect hash", async function () {
    const { contract } = await deployFixture();
    const reportId = 3;
    const correctHash = ethers.keccak256(ethers.toUtf8Bytes("correct-report"));
    const wrongHash = ethers.keccak256(ethers.toUtf8Bytes("wrong-report"));

    await contract.storeReportHash(reportId, correctHash);
    const isValid = await contract.verifyReportHash(reportId, wrongHash);
    expect(isValid).to.equal(false);
  });

  it("verifyReportHash returns false for reportId not stored", async function () {
    const { contract } = await deployFixture();
    const hash = ethers.keccak256(ethers.toUtf8Bytes("not-stored"));
    const isValid = await contract.verifyReportHash(9999, hash);
    expect(isValid).to.equal(false);
  });

  it("allows overwrite in open MVP mode and updates uploader", async function () {
    const { contract, owner, other } = await deployFixture();
    const reportId = 42;
    const oldHash = ethers.keccak256(ethers.toUtf8Bytes("old"));
    const newHash = ethers.keccak256(ethers.toUtf8Bytes("new"));

    await contract.connect(owner).storeReportHash(reportId, oldHash);
    await contract.connect(other).storeReportHash(reportId, newHash);

    const saved = await contract.reports(reportId);
    expect(saved.hash).to.equal(newHash);
    expect(saved.uploader).to.equal(other.address);
  });
});

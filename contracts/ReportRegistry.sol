// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract ReportRegistry {
    struct Report {
        bytes32 hash;
        address uploader;
        uint256 timestamp;
    }

    mapping(uint256 => Report) public reports;

    event ReportStored(
        uint256 indexed reportId,
        bytes32 indexed hash,
        address indexed uploader,
        uint256 timestamp
    );

    function storeReportHash(uint256 reportId, bytes32 hash) public returns (bool) {
        reports[reportId] = Report({
            hash: hash,
            uploader: msg.sender,
            timestamp: block.timestamp
        });

        emit ReportStored(reportId, hash, msg.sender, block.timestamp);
        return true;
    }

    function verifyReportHash(uint256 reportId, bytes32 hash) public view returns (bool) {
        return reports[reportId].hash == hash;
    }
}

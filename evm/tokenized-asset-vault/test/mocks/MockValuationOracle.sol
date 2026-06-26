// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IValuationOracle} from "../../src/interfaces/IValuationOracle.sol";

/// @notice Settable oracle for tests. Stores a price and timestamp per asset.
contract MockValuationOracle is IValuationOracle {
    mapping(bytes32 => uint256) public price;
    mapping(bytes32 => uint256) public updatedAt;

    function setValuation(bytes32 assetId, uint256 pricePerShare, uint256 timestamp) external {
        price[assetId] = pricePerShare;
        updatedAt[assetId] = timestamp;
    }

    function valuation(bytes32 assetId) external view returns (uint256, uint256) {
        return (price[assetId], updatedAt[assetId]);
    }
}

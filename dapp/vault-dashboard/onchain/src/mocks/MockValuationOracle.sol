// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IValuationOracle} from "@vault-evm/interfaces/IValuationOracle.sol";

contract MockValuationOracle is IValuationOracle {
    uint256 public price;
    uint256 public updatedAt;

    constructor(uint256 initialPrice) {
        price = initialPrice;
        updatedAt = block.timestamp;
    }

    function setPrice(uint256 newPrice) external {
        price = newPrice;
        updatedAt = block.timestamp;
    }

    function valuation(bytes32) external view returns (uint256, uint256) {
        return (price, updatedAt);
    }
}

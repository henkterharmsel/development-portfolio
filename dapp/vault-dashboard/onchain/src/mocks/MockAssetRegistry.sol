// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IAssetRegistry} from "@vault-evm/interfaces/IAssetRegistry.sol";

contract MockAssetRegistry is IAssetRegistry {
    bool public issuable = true;
    bool public redeemable = true;

    function setFlags(bool issuable_, bool redeemable_) external {
        issuable = issuable_;
        redeemable = redeemable_;
    }

    function isIssuable(bytes32) external view returns (bool) {
        return issuable;
    }

    function isRedeemable(bytes32) external view returns (bool) {
        return redeemable;
    }
}

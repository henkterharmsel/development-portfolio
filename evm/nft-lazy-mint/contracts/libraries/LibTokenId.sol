// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Token ids carry their creator in the high 160 bits and a per-creator
///         index in the low 96 bits. This gives every creator their own id
///         namespace without a registry, and lets the contract check that a
///         lazy-mint voucher was signed by the address that owns that namespace.
library LibTokenId {
    function build(address creator, uint96 index) internal pure returns (uint256) {
        return (uint256(uint160(creator)) << 96) | uint256(index);
    }

    function creatorOf(uint256 tokenId) internal pure returns (address) {
        return address(uint160(tokenId >> 96));
    }

    function indexOf(uint256 tokenId) internal pure returns (uint96) {
        return uint96(tokenId);
    }
}
